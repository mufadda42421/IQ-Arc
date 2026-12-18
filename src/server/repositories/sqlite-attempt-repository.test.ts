import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { AttemptRecord } from "./attempt-repository.js";
import { SqliteAttemptRepository } from "./sqlite-attempt-repository.js";

const temporaryDirectories: string[] = [];
const repositories: SqliteAttemptRepository[] = [];

afterEach(async () => {
  repositories.splice(0).forEach((repository) => repository.close());
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

describe("SqliteAttemptRepository", () => {
  it("persists an attempt and makes creation idempotent", async () => {
    const directory = await mkdtemp(join(tmpdir(), "iq-arc-sqlite-"));
    temporaryDirectories.push(directory);
    const repository = new SqliteAttemptRepository(join(directory, "attempts.sqlite"));
    repositories.push(repository);
    const attempt: AttemptRecord = {
      attemptId: "550e8400-e29b-41d4-a716-446655440000",
      questionSetId: "iq-arc-v1",
      result: {
        attemptId: "550e8400-e29b-41d4-a716-446655440000",
        questionSetId: "iq-arc-v1",
        score: 75,
        correctCount: 18,
        total: 24,
        estimatedIq: 118,
        iqRange: { low: 102, high: 131 },
        iqStandardError: 7.4,
        percentile: 81,
        completedAt: "2026-12-17T12:00:00.000Z",
        domainBreakdown: [],
      },
    };

    const created = await repository.createIfAbsent(attempt);
    const repeated = await repository.createIfAbsent({
      ...attempt,
      result: { ...attempt.result, score: 0 },
    });

    expect(created.created).toBe(true);
    expect(repeated.created).toBe(false);
    expect(repeated.attempt.result.score).toBe(75);
    expect((await repository.findById(attempt.attemptId))?.result.correctCount).toBe(18);
    expect(await repository.count()).toBe(1);
  });

  it("supports an in-memory database", async () => {
    const repository = new SqliteAttemptRepository(":memory:");
    repositories.push(repository);

    expect(await repository.findById("missing")).toBeNull();
    expect(await repository.count()).toBe(0);
  });
});
