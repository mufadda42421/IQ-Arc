import type { AttemptRecord, AttemptRepository } from "./attempt-repository.js";

export class InMemoryAttemptRepository implements AttemptRepository {
  readonly #attempts = new Map<string, AttemptRecord>();

  async findById(attemptId: string): Promise<AttemptRecord | null> {
    return this.#attempts.get(attemptId) ?? null;
  }

  async createIfAbsent(
    attempt: AttemptRecord,
  ): Promise<{ attempt: AttemptRecord; created: boolean }> {
    const existing = this.#attempts.get(attempt.attemptId);
    if (existing) {
      return { attempt: existing, created: false };
    }

    this.#attempts.set(attempt.attemptId, structuredClone(attempt));
    return { attempt: structuredClone(attempt), created: true };
  }

  async count(): Promise<number> {
    return this.#attempts.size;
  }
}
