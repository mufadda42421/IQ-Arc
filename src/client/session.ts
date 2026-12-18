import type { AttemptResult } from "../shared/types.js";

const STORAGE_KEY = "iq-arc-session-v1";

export interface StoredQuizState {
  phase: "quiz";
  questionSetId: string;
  attemptId: string;
  answers: Record<string, number>;
}

export interface StoredResultState {
  phase: "result";
  result: AttemptResult;
}

export type StoredSessionState = StoredQuizState | StoredResultState;

export function loadSessionState(): StoredSessionState | null {
  try {
    const rawValue = window.sessionStorage.getItem(STORAGE_KEY);
    if (!rawValue) {
      return null;
    }
    const parsed = JSON.parse(rawValue) as unknown;
    return isStoredSessionState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function saveSessionState(state: StoredSessionState): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Session persistence is an enhancement; the test remains usable without it.
  }
}

export function clearSessionState(): void {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore unavailable browser storage.
  }
}

function isStoredSessionState(value: unknown): value is StoredSessionState {
  if (typeof value !== "object" || value === null || !("phase" in value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.phase === "quiz") {
    return (
      typeof candidate.questionSetId === "string" &&
      typeof candidate.attemptId === "string" &&
      typeof candidate.answers === "object" &&
      candidate.answers !== null
    );
  }

  if (candidate.phase === "result") {
    return typeof candidate.result === "object" && candidate.result !== null;
  }

  return false;
}
