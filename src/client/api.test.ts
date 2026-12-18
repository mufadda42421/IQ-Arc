// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, fetchQuestionSet, submitAttempt } from "./api.js";

function jsonResponse(body: unknown, options: { ok?: boolean; status?: number } = {}): Response {
  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

function unreadableResponse(): Response {
  return {
    ok: true,
    status: 200,
    json: vi.fn().mockRejectedValue(new SyntaxError("Unexpected token")),
  } as unknown as Response;
}

const successBody = {
  success: true,
  data: { questionSetId: "fixture-v1", questions: [] },
};

describe("client API", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches the public question set and forwards an abort signal", async () => {
    fetchMock.mockResolvedValue(jsonResponse(successBody));
    const controller = new AbortController();

    await expect(fetchQuestionSet(controller.signal)).resolves.toEqual(successBody.data);
    expect(fetchMock).toHaveBeenCalledWith("/api/questions", { signal: controller.signal });
  });

  it("fetches questions without options when no signal is provided", async () => {
    fetchMock.mockResolvedValue(jsonResponse(successBody));

    await fetchQuestionSet();

    expect(fetchMock).toHaveBeenCalledWith("/api/questions", undefined);
  });

  it("serializes attempt answers as JSON payload entries", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ success: true, data: { score: 50 } }));

    await submitAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440000",
      questionSetId: "fixture-v1",
      answers: { q1: 1, q2: 0 },
    });

    expect(fetchMock).toHaveBeenCalledWith("/api/attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        attemptId: "550e8400-e29b-41d4-a716-446655440000",
        questionSetId: "fixture-v1",
        answers: [
          { questionId: "q1", selectedOption: 1 },
          { questionId: "q2", selectedOption: 0 },
        ],
      }),
    });
  });

  it("surfaces server error details as ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: {
            code: "RATE_LIMITED",
            message: "Slow down.",
            retryable: true,
          },
        },
        { ok: false, status: 429 },
      ),
    );

    await expect(fetchQuestionSet()).rejects.toMatchObject({
      name: "ApiError",
      message: "Slow down.",
      code: "RATE_LIMITED",
      retryable: true,
    });
  });

  it("uses safe defaults for an error response without details", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ success: true, data: null }, { ok: false, status: 503 }),
    );

    const error = await fetchQuestionSet().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      message: "The request could not be completed.",
      code: "REQUEST_FAILED",
      retryable: true,
    });
  });

  it("uses defaults when an error object omits retryable and code", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          success: false,
          error: { message: "Unavailable." },
        },
        { ok: false, status: 500 },
      ),
    );

    await expect(fetchQuestionSet()).rejects.toMatchObject({
      message: "Unavailable.",
      code: "REQUEST_FAILED",
      retryable: true,
    });
  });

  it("rejects with a readable error when the response is not JSON", async () => {
    fetchMock.mockResolvedValue(unreadableResponse());

    await expect(fetchQuestionSet()).rejects.toMatchObject({
      message: "The server returned an unreadable response.",
    });
  });
});
