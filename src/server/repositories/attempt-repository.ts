import type { AttemptResult } from "../../shared/types.js";

export interface AttemptRecord {
  attemptId: string;
  questionSetId: string;
  result: AttemptResult;
}

export interface AttemptRepository {
  findById(attemptId: string): Promise<AttemptRecord | null>;
  createIfAbsent(attempt: AttemptRecord): Promise<{ attempt: AttemptRecord; created: boolean }>;
  count(): Promise<number>;
}
