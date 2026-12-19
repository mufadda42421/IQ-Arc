import { randomUUID } from "node:crypto";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { questionSet } from "./data/question-bank.ts";
import { createVercelApp } from "./vercel-app.ts";

describe("Vercel serverless app", () => {
  it("serves health and question set data", async () => {
    const app = createVercelApp();

    const health = await request(app).get("/api/health").expect(200);
    expect(health.body).toEqual({
      success: true,
      data: { status: "ok", questionSetId: questionSet.id },
    });

    const questions = await request(app).get("/api/questions").expect(200);
    expect(questions.body.data).toMatchObject({
      questionSetId: questionSet.id,
      questionCount: 24,
    });
    expect(JSON.stringify(questions.body)).not.toContain("correctOption");
  });

  it("scores attempts deterministically without persistent storage", async () => {
    const app = createVercelApp();
    const attemptId = randomUUID();
    const payload = {
      attemptId,
      questionSetId: questionSet.id,
      answers: questionSet.questions.map((question) => ({
        questionId: question.id,
        selectedOption: question.correctOption,
      })),
    };

    const scored = await request(app).post("/api/attempts").send(payload).expect(201);
    expect(scored.body.data.score).toBe(100);

    const replay = await request(app).post("/api/attempts").send(payload).expect(200);
    expect(replay.body.data).toEqual(scored.body.data);
  });

  it("returns structured errors for unknown API routes and invalid input", async () => {
    const app = createVercelApp();

    const missing = await request(app).get("/api/not-a-route").expect(404);
    expect(missing.body.error.code).toBe("NOT_FOUND");

    const invalid = await request(app).post("/api/attempts").send({ bad: true }).expect(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
});
