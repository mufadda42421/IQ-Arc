import "dotenv/config";
import { resolve } from "node:path";
import { createApp } from "./http/app.js";
import { e2eQuestionSet, questionSet } from "./data/question-bank.js";
import { SqliteAttemptRepository } from "./repositories/sqlite-attempt-repository.js";

const port = parsePositiveInteger(process.env.PORT, 8787);
const trustProxyHops = parseNonNegativeInteger(process.env.TRUST_PROXY_HOPS, 0);
const activeQuestionSet = process.env.QUESTION_SET === "e2e" ? e2eQuestionSet : questionSet;
const databasePath = process.env.DATABASE_PATH ?? resolve(process.cwd(), "data", "attempts.sqlite");
const repository = new SqliteAttemptRepository(databasePath);

const clientDirectory =
  process.env.NODE_ENV === "production" ? resolve(process.cwd(), "dist", "client") : undefined;

const app = createApp({
  attemptRepository: repository,
  questionSet: activeQuestionSet,
  trustProxyHops,
  ...(clientDirectory ? { clientDirectory } : {}),
});

const server = app.listen(port, "127.0.0.1", () => {
  console.info(`IQ Arc server listening on http://127.0.0.1:${port}`);
});

function shutdown(): void {
  server.close(() => {
    repository.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

function parsePositiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}
