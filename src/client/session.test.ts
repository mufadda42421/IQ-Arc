// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSessionState,
  loadSessionState,
  saveSessionState,
  type StoredQuizState,
  type StoredResultState,
} from "./session.js";

const STORAGE_KEY = "iq-arc-session-v1";

const quizState: StoredQuizState = {
  phase: "quiz",
  questionSetId: "fixture-v1",
  attemptId: "550e8400-e29b-41d4-a716-446655440000",
  answers: { q1: 2 },
};

const resultState: StoredResultState = {
  phase: "result",
  result: {
    attemptId: "550e8400-e29b-41d4-a716-446655440000",
    questionSetId: "fixture-v1",
    score: 50,
    correctCount: 12,
    total: 24,
    estimatedIq: 100,
    iqRange: { low: 88, high: 112 },
    iqStandardError: 6.1,
    percentile: 50,
    completedAt: "2026-12-17T12:00:00.000Z",
    domainBreakdown: [],
  },
};

describe("session state", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
  });

  it("returns null when no session is stored", () => {
    expect(loadSessionState()).toBeNull();
  });

  it("round-trips quiz and result state through sessionStorage", () => {
    saveSessionState(quizState);
    expect(loadSessionState()).toEqual(quizState);

    saveSessionState(resultState);
    expect(loadSessionState()).toEqual(resultState);

    clearSessionState();
    expect(loadSessionState()).toBeNull();
  });

  it("ignores invalid JSON and unsupported stored values", () => {
    window.sessionStorage.setItem(STORAGE_KEY, "{not-json");
    expect(loadSessionState()).toBeNull();

    for (const invalid of ["not-an-object", "null", "{}", JSON.stringify({ phase: "intro" })]) {
      window.sessionStorage.setItem(STORAGE_KEY, invalid);
      expect(loadSessionState()).toBeNull();
    }
  });

  it("rejects quiz snapshots with missing or mistyped fields", () => {
    for (const candidate of [
      { phase: "quiz" },
      { phase: "quiz", questionSetId: 1, attemptId: "a", answers: {} },
      { phase: "quiz", questionSetId: "set", attemptId: 2, answers: {} },
      { phase: "quiz", questionSetId: "set", attemptId: "a", answers: null },
      { phase: "quiz", questionSetId: "set", attemptId: "a", answers: "bad" },
    ]) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
      expect(loadSessionState()).toBeNull();
    }
  });

  it("rejects result snapshots without a result object", () => {
    for (const candidate of [{ phase: "result" }, { phase: "result", result: null }]) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(candidate));
      expect(loadSessionState()).toBeNull();
    }
  });

  it("degrades safely when storage access throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadSessionState()).toBeNull();

    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => saveSessionState(quizState)).not.toThrow();

    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => clearSessionState()).not.toThrow();
  });
});
