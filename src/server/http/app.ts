import { resolve } from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import type { ApiFailure, PublicQuestionSet } from "../../shared/types.js";
import type { QuestionSet } from "../domain/question-set.js";
import { toPublicQuestion } from "../domain/question-set.js";
import { ConfigurationError, UnknownQuestionError, scoreAttempt } from "../domain/scoring.js";
import {
  createRateLimit,
  InMemoryRateLimitStore,
  type RateLimitStore,
} from "../middleware/rate-limit.js";
import type { AttemptRepository } from "../repositories/attempt-repository.js";
import { createAttemptSchema } from "./contracts.js";

export interface Clock {
  now(): Date;
}

export interface AppDependencies {
  attemptRepository: AttemptRepository;
  questionSet: QuestionSet;
  clock?: Clock;
  rateLimitStore?: RateLimitStore;
  trustProxyHops?: number;
  clientDirectory?: string;
}

const defaultClock: Clock = { now: () => new Date() };

export function createApp(dependencies: AppDependencies): Express {
  const app = express();
  const clock = dependencies.clock ?? defaultClock;
  const rateLimitStore = dependencies.rateLimitStore ?? new InMemoryRateLimitStore();
  const attemptSchema = createAttemptSchema(dependencies.questionSet.questions.length);

  app.disable("x-powered-by");
  app.set("trust proxy", dependencies.trustProxyHops ?? 0);
  app.use(helmet());
  app.use(express.json({ limit: "32kb" }));

  app.use(
    "/api",
    createRateLimit({
      store: rateLimitStore,
      scope: "general",
      limit: 60,
      windowMs: 60_000,
      key: ipKey,
      message: "Too many requests. Please wait a moment and try again.",
    }),
  );

  app.get("/api/health", (_request, response) => {
    response.json({
      success: true,
      data: {
        status: "ok",
        questionSetId: dependencies.questionSet.id,
      },
    });
  });

  app.get("/api/questions", (_request, response) => {
    const publicQuestionSet: PublicQuestionSet = {
      questionSetId: dependencies.questionSet.id,
      title: dependencies.questionSet.title,
      description: dependencies.questionSet.description,
      questionCount: dependencies.questionSet.questions.length,
      domains: dependencies.questionSet.domains,
      questions: dependencies.questionSet.questions.map(toPublicQuestion),
    };

    response.json({ success: true, data: publicQuestionSet });
  });

  app.post(
    "/api/attempts",
    createRateLimit({
      store: rateLimitStore,
      scope: "attempt",
      limit: 30,
      windowMs: 60_000,
      key: ipKey,
      message: "Too many test submissions. Please wait a minute and try again.",
    }),
    async (request, response, next) => {
      try {
        const parsed = attemptSchema.safeParse(request.body);
        if (!parsed.success) {
          sendValidationError(response, parsed.error.issues);
          return;
        }

        const existing = await dependencies.attemptRepository.findById(parsed.data.attemptId);
        if (existing) {
          response.status(200).json({ success: true, data: existing.result });
          return;
        }

        if (parsed.data.questionSetId !== dependencies.questionSet.id) {
          sendFailure(
            response,
            409,
            "QUESTION_SET_CONFLICT",
            "This test version is no longer current.",
            false,
          );
          return;
        }

        let result;
        try {
          result = scoreAttempt({
            attemptId: parsed.data.attemptId,
            questionSetId: parsed.data.questionSetId,
            answers: parsed.data.answers,
            questionSet: dependencies.questionSet,
            completedAt: clock.now(),
          });
        } catch (error) {
          if (error instanceof UnknownQuestionError) {
            sendValidationError(response, [
              {
                path: ["answers"],
                message: "One or more question identifiers are unknown",
                code: "custom",
              },
            ]);
            return;
          }
          if (error instanceof ConfigurationError) {
            sendFailure(
              response,
              503,
              "TEST_NOT_CONFIGURED",
              "The test is temporarily unavailable.",
              false,
            );
            return;
          }
          throw error;
        }

        const saved = await dependencies.attemptRepository.createIfAbsent({
          attemptId: result.attemptId,
          questionSetId: result.questionSetId,
          result,
        });

        response
          .status(saved.created ? 201 : 200)
          .json({ success: true, data: saved.attempt.result });
      } catch (error) {
        next(error);
      }
    },
  );

  app.use("/api", (_request, response) => {
    sendFailure(response, 404, "NOT_FOUND", "API route not found.", false);
  });

  if (dependencies.clientDirectory) {
    const clientDirectory = resolve(dependencies.clientDirectory);
    app.use(
      express.static(clientDirectory, {
        index: false,
        maxAge: dependencies.trustProxyHops ? "1h" : 0,
      }),
    );
    app.use((request, response, next) => {
      if (request.method !== "GET" || !request.accepts("html")) {
        next();
        return;
      }
      response.sendFile(resolve(clientDirectory, "index.html"));
    });
  }

  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    void _next;
    if (isMalformedJsonError(error)) {
      sendFailure(response, 400, "INVALID_JSON", "The request body is not valid JSON.", false);
      return;
    }
    if (isPayloadTooLargeError(error)) {
      sendFailure(response, 413, "PAYLOAD_TOO_LARGE", "The request body is too large.", false);
      return;
    }

    console.error("Unhandled API error", error instanceof Error ? error.message : "Unknown error");
    sendFailure(response, 500, "INTERNAL_ERROR", "Something went wrong. Please try again.", true);
  });

  return app;
}

function ipKey(request: Request): string {
  return request.ip || request.socket.remoteAddress || "unknown";
}

function sendValidationError(
  response: Response,
  issues: Array<{ path: PropertyKey[]; message: string; code?: string }>,
): void {
  const details = issues.map((issue) => ({
    field: issue.path.map(String).join("."),
    message: issue.message,
  }));
  const failure: ApiFailure = {
    success: false,
    error: {
      code: "VALIDATION_ERROR",
      message: "Please check the information and try again.",
      details,
    },
  };
  response.status(400).json(failure);
}

function sendFailure(
  response: Response,
  status: number,
  code: string,
  message: string,
  retryable: boolean,
): void {
  const failure: ApiFailure = {
    success: false,
    error: { code, message, retryable },
  };
  response.status(status).json(failure);
}

function isMalformedJsonError(error: unknown): boolean {
  return (
    error instanceof SyntaxError && typeof error === "object" && error !== null && "body" in error
  );
}

function isPayloadTooLargeError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    (error as { type?: unknown }).type === "entity.too.large"
  );
}
