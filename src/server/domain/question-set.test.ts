import { describe, expect, it } from "vitest";
import type { Question } from "../domain/question-set.js";
import { toPublicQuestion } from "./question-set.js";

const baseQuestion: Question = {
  id: "spatial-01",
  domain: "spatial",
  prompt: "Which pattern completes the grid?",
  options: ["A", "B", "C", "D"],
  correctOption: 2,
  explanation: "The missing cell continues the alternating sequence.",
  difficulty: 0.5,
};

const matrixVisual: NonNullable<Question["visual"]> = {
  kind: "matrix",
  grid: [["circle", null]],
  missing: { row: 0, col: 1 },
  options: [{ grid: [["circle"]] }, { grid: [["square"]] }],
};

describe("toPublicQuestion", () => {
  it("omits answer-key fields and copies the options array", () => {
    const publicQuestion = toPublicQuestion(baseQuestion);

    expect(publicQuestion).toEqual({
      id: "spatial-01",
      domain: "spatial",
      prompt: "Which pattern completes the grid?",
      options: ["A", "B", "C", "D"],
    });
    expect(publicQuestion).not.toHaveProperty("correctOption");
    expect(publicQuestion).not.toHaveProperty("explanation");
    expect(publicQuestion).not.toHaveProperty("difficulty");
    expect(publicQuestion.options).not.toBe(baseQuestion.options);
    expect("visual" in publicQuestion).toBe(false);
  });

  it("deeply clones attached visuals so callers cannot mutate the source", () => {
    const source: Question = { ...baseQuestion, visual: matrixVisual };
    const publicQuestion = toPublicQuestion(source);

    expect(publicQuestion.visual).toEqual(matrixVisual);
    expect(publicQuestion.visual).not.toBe(matrixVisual);

    if (publicQuestion.visual?.kind === "matrix") {
      publicQuestion.visual.grid[0]![0] = "star";
    }

    expect(matrixVisual.grid[0]![0]).toBe("circle");
  });
});
