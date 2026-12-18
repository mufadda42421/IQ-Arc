import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AttemptResult } from "../../shared/types.ts";
import type { AttemptRecord, AttemptRepository } from "./attempt-repository.ts";

interface AttemptRow {
  attempt_id: string;
  question_set_id: string;
  result_json: string;
}

export class SqliteAttemptRepository implements AttemptRepository {
  readonly #database: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      mkdirSync(dirname(databasePath), { recursive: true });
    }

    this.#database = new DatabaseSync(databasePath);
    this.#database.exec("PRAGMA journal_mode = WAL;");
    this.#database.exec("PRAGMA busy_timeout = 5000;");
    this.#database.exec(`
      CREATE TABLE IF NOT EXISTS attempts (
        attempt_id TEXT PRIMARY KEY,
        question_set_id TEXT NOT NULL,
        result_json TEXT NOT NULL,
        completed_at TEXT NOT NULL
      );
    `);
  }

  async findById(attemptId: string): Promise<AttemptRecord | null> {
    const row = this.#database
      .prepare("SELECT attempt_id, question_set_id, result_json FROM attempts WHERE attempt_id = ?")
      .get(attemptId) as AttemptRow | undefined;

    return row ? this.#toAttempt(row) : null;
  }

  async createIfAbsent(
    attempt: AttemptRecord,
  ): Promise<{ attempt: AttemptRecord; created: boolean }> {
    const result = this.#database
      .prepare(
        `
        INSERT OR IGNORE INTO attempts (
          attempt_id,
          question_set_id,
          result_json,
          completed_at
        ) VALUES (?, ?, ?, ?)
      `,
      )
      .run(
        attempt.attemptId,
        attempt.questionSetId,
        JSON.stringify(attempt.result),
        attempt.result.completedAt,
      );

    const created = Number(result.changes) === 1;
    if (created) {
      return { attempt: structuredClone(attempt), created: true };
    }

    const existing = await this.findById(attempt.attemptId);
    if (!existing) {
      throw new Error("Attempt insert was ignored but no stored attempt was found");
    }
    return { attempt: existing, created: false };
  }

  async count(): Promise<number> {
    const row = this.#database.prepare("SELECT COUNT(*) AS count FROM attempts").get() as {
      count: number;
    };
    return Number(row.count);
  }

  close(): void {
    this.#database.close();
  }

  #toAttempt(row: AttemptRow): AttemptRecord {
    return {
      attemptId: row.attempt_id,
      questionSetId: row.question_set_id,
      result: JSON.parse(row.result_json) as AttemptResult,
    };
  }
}
