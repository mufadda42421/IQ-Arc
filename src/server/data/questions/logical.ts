import type { Question } from "../../domain/question-set.js";

export const logicalQuestions: Question[] = [
  {
    id: "q01",
    domain: "logical",
    prompt:
      "All Nors are Veks, no Veks are Tals, and all Pims are Veks. Which statement must be true?",
    options: ["No Pims are Tals", "All Pims are Nors", "Some Tals are Nors", "All Tals are Veks"],
    correctOption: 0,
    explanation: "Every Pim is a Vek, and no Vek is a Tal. Therefore, no Pim can be a Tal.",
    difficulty: 1.0,
  },
  {
    id: "q02",
    domain: "logical",
    prompt:
      "Four tasks must be completed. A precedes B, C precedes A, and B precedes D. What is the only possible order?",
    options: ["A, B, C, D", "C, A, B, D", "C, A, D, B", "A, C, B, D"],
    correctOption: 1,
    explanation: "The stated dependencies force the order C, A, B, D.",
    difficulty: 0.25,
  },
  {
    id: "q03",
    domain: "logical",
    prompt: "If P is true, then Q is true. Q is false. What must follow?",
    options: ["P is true", "Q is true", "P and Q are true", "P is false"],
    correctOption: 3,
    explanation: "If P implied Q but Q is false, P must also be false.",
    difficulty: 0,
  },
  {
    id: "q04",
    domain: "logical",
    prompt:
      "Three boxes, A, B, and C, contain a ring, a cube, and a sphere, one each. B does not contain the cube, A does not contain the sphere, and B contains the ring. What does A contain?",
    options: ["Ring", "Sphere", "Cube", "Diamond"],
    correctOption: 2,
    explanation: "B has the ring, and A cannot have the sphere, so A must have the cube.",
    difficulty: 0.25,
  },
  {
    id: "q05",
    domain: "logical",
    prompt: "Some Zaps are Mets. All Mets are Lums. Which conclusion must be true?",
    options: ["Some Zaps are Lums", "All Zaps are Lums", "No Zaps are Mets", "All Lums are Mets"],
    correctOption: 0,
    explanation: "The Zaps that are Mets must also be Lums because every Met is a Lum.",
    difficulty: 0,
  },
  {
    id: "q06",
    domain: "logical",
    prompt:
      "The symbols A, B, C, and D represent numbers. If A + B = 10, B + C = 14, and C + D = 18, what is A + D?",
    options: ["10", "14", "12", "16"],
    correctOption: 1,
    explanation: "Adding the first and third equations and subtracting the second gives A + D = 14.",
    difficulty: 1.75,
  },
];
