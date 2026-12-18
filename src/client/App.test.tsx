// @vitest-environment jsdom
import "./test-setup.js";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AttemptResult, PublicQuestionSet } from "../shared/types.js";
import { App } from "./App.js";
import { ApiError, fetchQuestionSet, submitAttempt } from "./api.js";
import { loadSessionState } from "./session.js";
import { downloadCertificate } from "./features/results/certificate.js";

vi.mock("./api.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api.js")>();
  return {
    ...actual,
    fetchQuestionSet: vi.fn(),
    submitAttempt: vi.fn(),
  };
});

vi.mock("./features/results/certificate.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./features/results/certificate.js")>();
  return {
    ...actual,
    downloadCertificate: vi.fn(),
  };
});

const mockedDownloadCertificate = vi.mocked(downloadCertificate);

const mockedFetchQuestionSet = vi.mocked(fetchQuestionSet);
const mockedSubmitAttempt = vi.mocked(submitAttempt);

const questionSet: PublicQuestionSet = {
  questionSetId: "fixture-v1",
  title: "Fixture IQ test",
  description: "A deterministic test set",
  questionCount: 2,
  domains: {
    logical: "Logical reasoning",
    verbal: "Verbal reasoning",
    numerical: "Numerical reasoning",
    spatial: "Spatial reasoning",
  },
  questions: [
    {
      id: "q1",
      domain: "numerical",
      prompt: "What is 2 + 3?",
      options: ["4", "5", "6", "7"],
    },
    {
      id: "q2",
      domain: "verbal",
      prompt: "Which word is the opposite of hot?",
      options: ["cold", "warm", "fast", "loud"],
    },
  ],
};

const result: AttemptResult = {
  attemptId: "550e8400-e29b-41d4-a716-446655440000",
  questionSetId: "fixture-v1",
  score: 100,
  correctCount: 2,
  total: 2,
  estimatedIq: 120,
  iqRange: { low: 104, high: 133 },
  iqStandardError: 7.4,
  percentile: 91,
  completedAt: "2026-12-17T12:00:00.000Z",
  domainBreakdown: [
    { domain: "numerical", correct: 1, total: 1, percentage: 100 },
    { domain: "verbal", correct: 1, total: 1, percentage: 100 },
  ],
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function answerBothQuestions(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("radio", { name: "5" }));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await user.click(await screen.findByRole("radio", { name: "cold" }));
  await user.click(screen.getByRole("button", { name: "See my result" }));
}

describe("App", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    mockedFetchQuestionSet.mockReset().mockResolvedValue(questionSet);
    mockedSubmitAttempt.mockReset().mockResolvedValue(result);
  });

  afterEach(() => {
    window.sessionStorage.clear();
  });

  it("shows the landing page and footer before a test starts", () => {
    render(<App />);

    expect(
      screen.getByRole("heading", { name: /measure the shape of your reasoning/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /start the free test/i })).toBeInTheDocument();
    expect(screen.getByText(/not a clinical assessment/i)).toBeInTheDocument();
    expect(mockedFetchQuestionSet).not.toHaveBeenCalled();
  });

  it("shows a loading state, then loads a fresh quiz and persists the attempt", async () => {
    const user = userEvent.setup();
    const pending = deferred<PublicQuestionSet>();
    mockedFetchQuestionSet.mockReturnValueOnce(pending.promise);
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));

    expect(screen.getByText(/loading the question set/i)).toBeInTheDocument();
    expect(mockedFetchQuestionSet).toHaveBeenCalledTimes(1);

    pending.resolve(questionSet);

    expect(await screen.findByRole("heading", { name: "What is 2 + 3?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "4" })).not.toBeChecked();

    const stored = loadSessionState();
    expect(stored).toMatchObject({
      phase: "quiz",
      questionSetId: "fixture-v1",
      attemptId: expect.any(String),
      answers: {},
    });
  });

  it("saves answers as they change, submits them, and persists the result", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));

    await user.click(await screen.findByRole("radio", { name: "5" }));
    expect(loadSessionState()).toMatchObject({
      phase: "quiz",
      answers: { q1: 1 },
    });

    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(await screen.findByRole("radio", { name: "cold" }));
    await user.click(screen.getByRole("button", { name: "See my result" }));

    expect(await screen.findByRole("heading", { name: "Your result" })).toBeInTheDocument();
    expect(mockedSubmitAttempt).toHaveBeenCalledWith({
      attemptId: expect.any(String),
      questionSetId: "fixture-v1",
      answers: { q1: 1, q2: 0 },
    });
    expect(screen.getByText("100 / 100")).toBeInTheDocument();
    expect(loadSessionState()).toEqual({ phase: "result", result });
  });

  it("restores a stored result without reloading the question set", () => {
    window.sessionStorage.setItem("iq-arc-session-v1", JSON.stringify({ phase: "result", result }));

    render(<App />);

    expect(screen.getByRole("heading", { name: "Your result" })).toBeInTheDocument();
    expect(screen.getByText("2 of 2 correct")).toBeInTheDocument();
    expect(mockedFetchQuestionSet).not.toHaveBeenCalled();
  });

  it("restores an in-progress quiz when the question set version matches", async () => {
    window.sessionStorage.setItem(
      "iq-arc-session-v1",
      JSON.stringify({
        phase: "quiz",
        questionSetId: "fixture-v1",
        attemptId: "restored-attempt",
        answers: { q1: 2 },
      }),
    );

    render(<App />);

    expect(await screen.findByRole("heading", { name: "What is 2 + 3?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "6" })).toBeChecked();
    expect(loadSessionState()).toMatchObject({ attemptId: "restored-attempt", answers: { q1: 2 } });
  });

  it("starts a fresh attempt when a stored quiz belongs to an older question set", async () => {
    window.sessionStorage.setItem(
      "iq-arc-session-v1",
      JSON.stringify({
        phase: "quiz",
        questionSetId: "old-v1",
        attemptId: "stale-attempt",
        answers: { q1: 2 },
      }),
    );

    render(<App />);

    expect(await screen.findByRole("heading", { name: "What is 2 + 3?" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "4" })).not.toBeChecked();
    expect(loadSessionState()).toMatchObject({
      phase: "quiz",
      questionSetId: "fixture-v1",
      answers: {},
    });
    expect(loadSessionState()).not.toMatchObject({ attemptId: "stale-attempt" });
  });

  it("shows an API load error and recovers when retry succeeds", async () => {
    const user = userEvent.setup();
    mockedFetchQuestionSet
      .mockRejectedValueOnce(
        new ApiError("The test is taking a break.", "SERVICE_UNAVAILABLE", true),
      )
      .mockResolvedValueOnce(questionSet);
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));

    expect(await screen.findByRole("heading", { name: "The test could not start." })).toBeVisible();
    expect(screen.getByText("The test is taking a break.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("heading", { name: "What is 2 + 3?" })).toBeInTheDocument();
    expect(mockedFetchQuestionSet).toHaveBeenCalledTimes(2);
  });

  it("uses a generic load error for unexpected failures", async () => {
    const user = userEvent.setup();
    mockedFetchQuestionSet.mockRejectedValueOnce(new Error("socket hang up"));
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));

    expect(
      await screen.findByText(/the test could not be loaded\. check your connection/i),
    ).toBeInTheDocument();
  });

  it("keeps the quiz open and explains an API submission error", async () => {
    const user = userEvent.setup();
    mockedSubmitAttempt
      .mockRejectedValueOnce(new ApiError("Please slow down.", "RATE_LIMITED", true))
      .mockResolvedValueOnce(result);
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));
    await answerBothQuestions(user);

    expect(await screen.findByRole("alert")).toHaveTextContent("Please slow down.");
    expect(
      screen.getByRole("heading", { name: "Which word is the opposite of hot?" }),
    ).toBeInTheDocument();
    expect(loadSessionState()).toMatchObject({ phase: "quiz" });

    await user.click(screen.getByRole("button", { name: "See my result" }));

    expect(await screen.findByRole("heading", { name: "Your result" })).toBeInTheDocument();
    expect(mockedSubmitAttempt).toHaveBeenCalledTimes(2);
  });

  it("uses a generic submission error for unexpected failures", async () => {
    const user = userEvent.setup();
    mockedSubmitAttempt.mockRejectedValueOnce(new Error("network down"));
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));
    await answerBothQuestions(user);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not score your test. Please try again.",
    );
  });

  it("downloads a certificate with the entered name for the completed attempt", async () => {
    const user = userEvent.setup();
    mockedDownloadCertificate.mockResolvedValueOnce("IQ-Arc-Certificate-Ada-Lovelace.png");
    render(<App />);

    await user.click(screen.getByRole("button", { name: /start the free test/i }));
    await answerBothQuestions(user);
    await screen.findByRole("heading", { name: "Your result" });

    await user.type(screen.getByLabelText(/name on certificate/i), "Ada Lovelace");
    await user.click(screen.getByRole("button", { name: /download certificate/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "Downloaded IQ-Arc-Certificate-Ada-Lovelace.png",
    );
    expect(mockedDownloadCertificate).toHaveBeenCalledWith({
      name: "Ada Lovelace",
      result,
    });
  });

  it("clears the stored result and starts a fresh quiz when retaking the test", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem("iq-arc-session-v1", JSON.stringify({ phase: "result", result }));
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Retake the test" }));

    expect(await screen.findByRole("heading", { name: "What is 2 + 3?" })).toBeInTheDocument();
    expect(loadSessionState()).toMatchObject({ phase: "quiz", answers: {} });
    await waitFor(() => expect(mockedFetchQuestionSet).toHaveBeenCalledTimes(1));
  });
});
