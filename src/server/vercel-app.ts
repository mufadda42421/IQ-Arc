import { questionSet } from "./data/question-bank.ts";
import { createApp } from "./http/app.ts";
import { InMemoryAttemptRepository } from "./repositories/in-memory-attempt-repository.ts";

/**
 * Builds the Express app used by the Vercel serverless function.
 *
 * Serverless instances have an ephemeral, read-only filesystem, so attempts are
 * kept in memory instead of SQLite. Scoring is deterministic, so a retried
 * attempt still receives the same result from any instance.
 */
export function createVercelApp() {
  return createApp({
    attemptRepository: new InMemoryAttemptRepository(),
    questionSet,
    trustProxyHops: 1,
  });
}
