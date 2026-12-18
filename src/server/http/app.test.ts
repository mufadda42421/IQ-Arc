import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { QuestionSet } from "../domain/question-set.js";
import { InMemoryAttemptRepository } from "../repositories/in-memory-attempt-repository.js";
import type { RateLimitStore } from "../middleware/rate-limit.js";
import { makeQuestionSet } from "../../../tests/fixtures/question-set.js";
import { createApp, type AppDependencies } from "./app.js";

const questionSet = makeQuestionSet();

function makeApp(overrides: Partial<AppDependencies> = {}) {
  const repository = new InMemoryAttemptRepository();
  const app = createApp({
    attemptRepository: repository,
    questionSet,
    clock: { now: () => new Date("2026-12-17T12:00:00.000Z") },
    ...overrides,
  });

  return { app, repository };
}

function validAttempt(attemptId = randomUUID()) {
  return {
    attemptId,
    questionSetId: questionSet.id,
    answers: questionSet.questions.map((question) => ({
      questionId: question.id,
      selectedOption: question.correctOption,
    })),
  };
}

const temporaryDirectories: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("app defaults and routing", () => {
  it("works with only the required dependencies, exposes health, and replays attempts", async () => {
    const repository = new InMemoryAttemptRepository();
    const app = createApp({ attemptRepository: repository, questionSet });

    const health = await request(app).get("/api/health").expect(200);
    expect(health.body).toEqual({
      success: true,
      data: { status: "ok", questionSetId: questionSet.id },
    });

    const payload = validAttempt();
    const scored = await request(app).post("/api/attempts").send(payload).expect(201);
    expect(scored.body.data.score).toBe(100);
    expect(Number.isNaN(Date.parse(scored.body.data.completedAt))).toBe(false);

    const replay = await request(app).post("/api/attempts").send(payload).expect(200);
    expect(replay.body.data).toEqual(scored.body.data);
    expect(await repository.count()).toBe(1);
  });

  it("returns a structured 404 for unknown API routes", async () => {
    const { app } = makeApp();

    const response = await request(app).get("/api/does-not-exist").expect(404);

    expect(response.body).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "API route not found.", retryable: false },
    });
  });

  it("uses the public question set endpoint and preserves its summary fields", async () => {
    const { app } = makeApp();

    const response = await request(app).get("/api/questions").expect(200);

    expect(response.body.data).toMatchObject({
      questionSetId: questionSet.id,
      title: questionSet.title,
      description: questionSet.description,
      questionCount: 24,
      domains: questionSet.domains,
    });
  });

  it("enforces the general API rate limit with retry metadata", async () => {
    const { app } = makeApp();

    for (let index = 0; index < 60; index += 1) {
      await request(app).get("/api/health").expect(200);
    }

    const limited = await request(app).get("/api/health").expect(429);

    expect(limited.body).toEqual({
      success: false,
      error: {
        code: "RATE_LIMITED",
        message: "Too many requests. Please wait a moment and try again.",
        retryable: true,
      },
    });
    expect(Number(limited.headers["retry-after"])).toBeGreaterThanOrEqual(1);
    expect(limited.headers["ratelimit-remaining"]).toBe("0");
  });

  it("uses an injected rate limit store", async () => {
    const consume = vi.fn<RateLimitStore["consume"]>(() => ({
      allowed: true,
      remaining: 59,
      resetAt: 2_000_000,
    }));
    const { app } = makeApp({ rateLimitStore: { consume } });

    await request(app).get("/api/health").expect(200);

    expect(consume).toHaveBeenCalledTimes(1);
    expect(consume.mock.calls[0]?.[0]).toMatch(/^general:/);
  });
});

describe("attempt request validation and failures", () => {
  it("rejects oversized request bodies with a structured 413", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/attempts")
      .send({ attemptId: randomUUID(), padding: "x".repeat(40_000) })
      .expect(413);

    expect(response.body.error.code).toBe("PAYLOAD_TOO_LARGE");
    expect(response.body.error.retryable).toBe(false);
  });

  it("returns 503 when the active question set cannot be scored", async () => {
    const mutableSet: QuestionSet = {
      ...questionSet,
      questions: [...questionSet.questions],
    };
    const { app } = makeApp({ questionSet: mutableSet });
    const payload = validAttempt();
    mutableSet.questions.length = 0;

    const response = await request(app).post("/api/attempts").send(payload).expect(503);

    expect(response.body.error).toEqual({
      code: "TEST_NOT_CONFIGURED",
      message: "The test is temporarily unavailable.",
      retryable: false,
    });
  });

  it("rejects a non-JSON content type as a validation error", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/attempts")
      .set("Content-Type", "text/plain")
      .send("not json")
      .expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("reports field-level validation details", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/attempts")
      .send({ attemptId: "not-a-uuid", questionSetId: questionSet.id, answers: [] })
      .expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toEqual([
      expect.objectContaining({ field: "attemptId" }),
      expect.objectContaining({ field: "answers" }),
    ]);
  });

  it("maps malformed JSON to INVALID_JSON", async () => {
    const { app } = makeApp();

    const response = await request(app)
      .post("/api/attempts")
      .set("Content-Type", "application/json")
      .send("{not-json")
      .expect(400);

    expect(response.body.error).toEqual({
      code: "INVALID_JSON",
      message: "The request body is not valid JSON.",
      retryable: false,
    });
  });

  it("hides internal dependency failures behind a generic 500", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const repository = new InMemoryAttemptRepository();
    vi.spyOn(repository, "findById").mockRejectedValueOnce(
      new Error("db-password-should-not-leak"),
    );
    const { app } = makeApp({ attemptRepository: repository });

    const response = await request(app).post("/api/attempts").send(validAttempt()).expect(500);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "Something went wrong. Please try again.",
        retryable: true,
      },
    });
    expect(JSON.stringify(response.body)).not.toContain("db-password");
    expect(errorSpy).toHaveBeenCalledWith("Unhandled API error", "db-password-should-not-leak");
  });

  it.each([
    ["a string rejection", "raw failure", "Unknown error"],
    ["a bare SyntaxError", new SyntaxError("unexpected"), "unexpected"],
    ["an object with another type", { type: "other.failure" }, "Unknown error"],
    ["an object without a type", { reason: "broken" }, "Unknown error"],
  ])(
    "maps %s to a generic 500 without leaking details",
    async (_label, rejection, loggedMessage) => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const repository = new InMemoryAttemptRepository();
      vi.spyOn(repository, "findById").mockRejectedValueOnce(rejection);
      const { app } = makeApp({ attemptRepository: repository });

      const response = await request(app).post("/api/attempts").send(validAttempt()).expect(500);

      expect(response.body.error.code).toBe("INTERNAL_ERROR");
      expect(errorSpy).toHaveBeenCalledWith("Unhandled API error", loggedMessage);
    },
  );
});

describe("static client serving", () => {
  async function createClientDirectory() {
    const directory = await mkdtemp(join(tmpdir(), "iq-arc-client-"));
    temporaryDirectories.push(directory);
    await mkdir(join(directory, "assets"), { recursive: true });
    await writeFile(
      join(directory, "index.html"),
      '<!doctype html><html><body><div id="root">IQ Arc shell</div></body></html>',
    );
    await writeFile(join(directory, "assets", "app.js"), "console.log('asset');");
    return directory;
  }

  it("serves static assets and falls back to index.html for browser navigation", async () => {
    const clientDirectory = await createClientDirectory();
    const { app } = makeApp({ clientDirectory, trustProxyHops: 1 });

    const page = await request(app).get("/").set("Accept", "text/html").expect(200);
    expect(page.headers["content-type"]).toContain("text/html");
    expect(page.text).toContain("IQ Arc shell");

    const asset = await request(app).get("/assets/app.js").expect(200);
    expect(asset.text).toContain("asset");
    expect(asset.headers["cache-control"]).toBe("public, max-age=3600");

    const clientRoute = await request(app)
      .get("/some/client/route")
      .set("Accept", "text/html")
      .expect(200);
    expect(clientRoute.text).toContain("IQ Arc shell");

    const missingAsset = await request(app)
      .get("/missing.png")
      .set("Accept", "application/json")
      .expect(404);
    expect(missingAsset.text).not.toContain("IQ Arc shell");

    await request(app).post("/some/client/route").set("Accept", "text/html").expect(404);
  });

  it("does not cache static assets when the app is not behind a trusted proxy", async () => {
    const clientDirectory = await createClientDirectory();
    const { app } = makeApp({ clientDirectory });

    const asset = await request(app).get("/assets/app.js").expect(200);

    expect(asset.headers["cache-control"]).toBe("public, max-age=0");
  });

  it("does not serve a client shell when no client directory is configured", async () => {
    const { app } = makeApp();

    await request(app).get("/").set("Accept", "text/html").expect(404);
  });
});
