import type { QuestionSet } from "../domain/question-set.js";
import { logicalQuestions } from "./questions/logical.js";
import { numericalQuestions } from "./questions/numerical.js";
import { spatialQuestions } from "./questions/spatial.js";
import { verbalQuestions } from "./questions/verbal.js";

export const questionSet: QuestionSet = {
  id: "iq-arc-v1",
  title: "IQ Arc Reasoning Test",
  description: "A balanced 24-question reasoning check across four cognitive domains.",
  domains: {
    logical: "Logical reasoning",
    verbal: "Verbal reasoning",
    numerical: "Numerical reasoning",
    spatial: "Spatial reasoning",
  },
  questions: [...logicalQuestions, ...verbalQuestions, ...numericalQuestions, ...spatialQuestions],
};

export const e2eQuestionSet: QuestionSet = {
  id: "e2e-v1",
  title: "IQ Arc Reasoning Test",
  description: "Two deterministic questions for end-to-end verification.",
  domains: questionSet.domains,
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
