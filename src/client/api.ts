import type { ApiResponse, AttemptResult, PublicQuestionSet } from "../shared/types.js";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code = "REQUEST_FAILED",
    readonly retryable = true,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function fetchQuestionSet(signal?: AbortSignal): Promise<PublicQuestionSet> {
  const response = await fetch("/api/questions", signal ? { signal } : undefined);
  return parseResponse<PublicQuestionSet>(response);
}

export async function submitAttempt(input: {
  attemptId: string;
  questionSetId: string;
  answers: Record<string, number>;
}): Promise<AttemptResult> {
  const response = await fetch("/api/attempts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      attemptId: input.attemptId,
      questionSetId: input.questionSetId,
      answers: Object.entries(input.answers).map(([questionId, selectedOption]) => ({
        questionId,
        selectedOption,
      })),
    }),
  });
  return parseResponse<AttemptResult>(response);
}

async function parseResponse<T>(response: Response): Promise<T> {
  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError("The server returned an unreadable response.");
  }

  if (!response.ok || !body.success) {
    const error = body.success ? undefined : body.error;
    throw new ApiError(
      error?.message ?? "The request could not be completed.",
      error?.code,
      error?.retryable ?? true,
    );
  }

  return body.data;
}
