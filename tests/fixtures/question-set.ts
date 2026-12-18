import type { Question, QuestionSet } from "../../src/server/domain/question-set.js";

const domains = ["logical", "verbal", "numerical", "spatial"] as const;

export function makeQuestionSet(id = "fixture-v1"): QuestionSet {
  const questions = Array.from({ length: 24 }, (_, index) => {
    const domain = domains[index % domains.length]!;
    const correctOption = index % 4;

    return {
      id: `${domain}-${String(index + 1).padStart(2, "0")}`,
      domain,
      prompt: `Fixture question ${index + 1}`,
      options: [
        `Wrong option ${index + 1}A`,
        `Wrong option ${index + 1}B`,
        `Wrong option ${index + 1}C`,
        `Wrong option ${index + 1}D`,
      ] as [string, string, string, string],
      correctOption,
      explanation: "Fixture explanation",
      difficulty: 1.0,
    };
  });

  return {
    id,
    title: "Fixture IQ test",
    description: "A deterministic test set",
    domains: {
      logical: "Logical reasoning",
      verbal: "Verbal reasoning",
      numerical: "Numerical reasoning",
      spatial: "Spatial reasoning",
    },
    questions,
  };
}

export function withUniformDifficulty(questionSet: QuestionSet, difficulty: number): QuestionSet {
  return {
    ...questionSet,
    questions: questionSet.questions.map((question): Question => ({ ...question, difficulty })),
  };
}

export const twoQuestionSet: QuestionSet = {
  id: "e2e-v1",
  title: "End-to-end fixture",
  description: "Two deterministic questions",
  domains: {
    logical: "Logical reasoning",
    verbal: "Verbal reasoning",
    numerical: "Numerical reasoning",
    spatial: "Spatial reasoning",
  },
  questions: [
    {
      id: "q1",
      domain: "numerical",
      prompt: "What is 2 + 3?",
      options: ["4", "5", "6", "7"],
      correctOption: 1,
      explanation: "Two plus three equals five.",
      difficulty: -0.25,
    },
    {
      id: "q2",
      domain: "verbal",
      prompt: "Which word is the opposite of hot?",
      options: ["cold", "warm", "fast", "loud"],
      correctOption: 0,
      explanation: "Cold is the opposite of hot.",
      difficulty: 0.25,
    },
  ],
};
