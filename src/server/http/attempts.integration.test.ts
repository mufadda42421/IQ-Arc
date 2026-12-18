import { randomUUID } from "node:crypto";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { InMemoryAttemptRepository } from "../repositories/in-memory-attempt-repository.js";
import { makeQuestionSet } from "../../../tests/fixtures/question-set.js";

const questionSet = makeQuestionSet();

function createTestApp() {
  const repository = new InMemoryAttemptRepository();
  const app = createApp({
    attemptRepository: repository,
    questionSet,
    clock: { now: () => new Date("2026-12-17T12:00:00.000Z") },
  });

  return { app, repository };
}

function validAttempt(attemptId = randomUUID()) {
  return {
    attemptId,
    questionSetId: questionSet.id,
    answers: questionSet.questions.map((question) => ({
      questionId: question.id,
      selectedOption: question.correctOption,
    })),
  };
}

describe("attempt API", () => {
  let app: ReturnType<typeof createTestApp>["app"];
  let repository: InMemoryAttemptRepository;

  beforeEach(() => {
    ({ app, repository } = createTestApp());
  });

  it("returns the public question set without answer-key fields", async () => {
    const response = await request(app).get("/api/questions").expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.questionSetId).toBe(questionSet.id);
    expect(response.body.data.questionCount).toBe(24);
    expect(response.body.data.questions).toHaveLength(24);
    expect(response.body.data.questions[0]).not.toHaveProperty("correctOption");
    expect(response.body.data.questions[0]).not.toHaveProperty("explanation");
  });

  it("scores and persists a valid attempt", async () => {
    const payload = validAttempt();
    const response = await request(app).post("/api/attempts").send(payload).expect(201);

    expect(response.body.success).toBe(true);
    expect(response.body.data.score).toBe(100);
    expect(response.body.data.correctCount).toBe(24);
    expect(response.body.data.total).toBe(24);
    expect(await repository.findById(payload.attemptId)).not.toBeNull();
  });

  it("returns the original result when the same attempt is replayed", async () => {
    const payload = validAttempt();
    await request(app).post("/api/attempts").send(payload).expect(201);

    const replay = await request(app).post("/api/attempts").send(payload).expect(200);

    expect(replay.body.data.score).toBe(100);
    expect(replay.body.data.attemptId).toBe(payload.attemptId);
    expect(await repository.count()).toBe(1);
  });

  it("rejects unknown question identifiers", async () => {
    const payload = validAttempt();
    payload.answers[0] = { questionId: "unknown", selectedOption: 0 };

    const response = await request(app).post("/api/attempts").send(payload).expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects duplicate question identifiers", async () => {
    const payload = validAttempt();
    payload.answers[1] = { ...payload.answers[0]! };

    const response = await request(app).post("/api/attempts").send(payload).expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects client-injected score and answer-key fields", async () => {
    const payload = { ...validAttempt(), score: 100, correctOption: 0 };

    const response = await request(app).post("/api/attempts").send(payload).expect(400);

    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("rejects a stale question-set version", async () => {
    const payload = { ...validAttempt(), questionSetId: "stale-v1" };

    const response = await request(app).post("/api/attempts").send(payload).expect(409);

    expect(response.body.error.code).toBe("QUESTION_SET_CONFLICT");
  });

  it("rejects malformed JSON with a consistent error shape", async () => {
    const response = await request(app)
      .post("/api/attempts")
      .set("Content-Type", "application/json")
      .send("{not-json")
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe("INVALID_JSON");
  });

  it("does not expose the removed email endpoint", async () => {
    const payload = validAttempt();
    await request(app).post("/api/attempts").send(payload).expect(201);

    const response = await request(app)
      .post(`/api/attempts/${payload.attemptId}/email`)
      .send({ recipient: "candidate@example.com", consent: true })
      .expect(404);

    expect(response.body.error.code).toBe("NOT_FOUND");
  });
});
