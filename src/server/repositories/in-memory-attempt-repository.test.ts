import { describe, expect, it } from "vitest";
import { InMemoryAttemptRepository } from "./in-memory-attempt-repository.js";
import type { AttemptRecord } from "./attempt-repository.js";

const attempt: AttemptRecord = {
  attemptId: "550e8400-e29b-41d4-a716-446655440000",
  questionSetId: "fixture-v1",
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

describe("InMemoryAttemptRepository", () => {
  it("stores attempts once and returns the original on replay", async () => {
    const repository = new InMemoryAttemptRepository();

    expect(await repository.findById(attempt.attemptId)).toBeNull();

    const created = await repository.createIfAbsent(attempt);
    expect(created).toEqual({ attempt, created: true });
    expect(created.attempt).not.toBe(attempt);

    const repeated = await repository.createIfAbsent({
      ...attempt,
      result: { ...attempt.result, score: 0 },
    });
    expect(repeated.created).toBe(false);
    expect(repeated.attempt.result.score).toBe(50);
    expect(await repository.count()).toBe(1);

    created.attempt.result.score = 1;
    expect((await repository.findById(attempt.attemptId))?.result.score).toBe(50);
  });
});
