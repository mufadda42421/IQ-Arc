import type { Question } from "../../domain/question-set.js";

export const spatialQuestions: Question[] = [
  {
    id: "q19",
    domain: "spatial",
    prompt: "Rotate the upward arrow 90 degrees clockwise. Which symbol results?",
    options: [
      "Right-pointing arrow",
      "Down-pointing arrow",
      "Left-pointing arrow",
      "Up-pointing arrow",
    ],
    correctOption: 0,
    explanation: "An upward arrow rotated 90 degrees clockwise points to the right.",
    difficulty: -0.5,
    visual: { kind: "rotation", symbol: "arrowUp", degrees: 90, clockwise: true },
  },
  {
    id: "q20",
    domain: "spatial",
    prompt: "Rotate the right-pointing line 180 degrees clockwise. Which symbol results?",
    options: [
      "Right-pointing line",
      "Up-pointing line",
      "Down-pointing line",
      "Left-pointing line",
    ],
    correctOption: 3,
    explanation: "A right-pointing line rotated 180 degrees points to the left.",
    difficulty: -0.25,
    visual: { kind: "rotation", symbol: "lineRight", degrees: 180, clockwise: true },
  },
  {
    id: "q21",
    domain: "spatial",
    prompt: "Rotate the downward arrow 270 degrees clockwise. Which symbol results?",
    options: [
      "Up-pointing arrow",
      "Right-pointing arrow",
      "Down-pointing arrow",
      "Left-pointing arrow",
    ],
    correctOption: 1,
    explanation: "A downward arrow rotated 270 degrees clockwise points to the right.",
    difficulty: 0.75,
    visual: { kind: "rotation", symbol: "arrowDown", degrees: 270, clockwise: true },
  },
  {
    id: "q22",
    domain: "spatial",
    prompt:
      "In each row, the symbols shift one cell left, and the leftmost symbol wraps around to the right. Which symbol fills the blank?",
    options: ["Diamond", "Square", "Circle", "Triangle"],
    correctOption: 2,
    explanation: "The third row must be diamond, circle, circle.",
    difficulty: 1.5,
    visual: {
      kind: "matrix",
      grid: [
        ["circle", "square", "diamond"],
        ["square", "diamond", "circle"],
        ["diamond", "circle", null],
      ],
      missing: { row: 2, col: 2 },
      options: [
        {
          grid: [
            ["circle", "square", "diamond"],
            ["square", "diamond", "circle"],
            ["diamond", "circle", "diamond"],
          ],
        },
        {
          grid: [
            ["circle", "square", "diamond"],
            ["square", "diamond", "circle"],
            ["diamond", "circle", "square"],
          ],
        },
        {
          grid: [
            ["circle", "square", "diamond"],
            ["square", "diamond", "circle"],
            ["diamond", "circle", "circle"],
          ],
        },
        {
          grid: [
            ["circle", "square", "diamond"],
            ["square", "diamond", "circle"],
            ["diamond", "circle", "triangle"],
          ],
        },
      ],
    },
  },
  {
    id: "q23",
    domain: "spatial",
    prompt:
      "The main diagonal contains circles, while every cell outside that diagonal contains dots. Which symbol fills the blank?",
    options: ["Circle", "Dot", "Square", "Star"],
    correctOption: 0,
    explanation: "The blank is on the main diagonal, whose entries are all circles.",
    difficulty: 0.5,
    visual: {
      kind: "matrix",
      grid: [
        ["circle", "dot", "dot"],
        ["dot", "circle", "dot"],
        ["dot", "dot", null],
      ],
      missing: { row: 2, col: 2 },
      options: [
        {
          grid: [
            ["circle", "dot", "dot"],
            ["dot", "circle", "dot"],
            ["dot", "dot", "circle"],
          ],
        },
        {
          grid: [
            ["circle", "dot", "dot"],
            ["dot", "circle", "dot"],
            ["dot", "dot", "dot"],
          ],
        },
        {
          grid: [
            ["circle", "dot", "dot"],
            ["dot", "circle", "dot"],
            ["dot", "dot", "square"],
          ],
        },
        {
          grid: [
            ["circle", "dot", "dot"],
            ["dot", "circle", "dot"],
            ["dot", "dot", "star"],
          ],
        },
      ],
    },
  },
  {
    id: "q24",
    domain: "spatial",
    prompt:
      "The grid alternates square and circle like a checkerboard, starting with square at the top-left. Which symbol fills the blank?",
    options: ["Circle", "Square", "Triangle", "Diamond"],
    correctOption: 1,
    explanation: "The bottom-right cell is on the same checkerboard color as the top-left cell.",
    difficulty: 2.0,
    visual: {
      kind: "matrix",
      grid: [
        ["square", "circle", "square"],
        ["circle", "square", "circle"],
        ["square", "circle", null],
      ],
      missing: { row: 2, col: 2 },
      options: [
        {
          grid: [
            ["square", "circle", "square"],
            ["circle", "square", "circle"],
            ["square", "circle", "circle"],
          ],
        },
        {
          grid: [
            ["square", "circle", "square"],
            ["circle", "square", "circle"],
            ["square", "circle", "square"],
          ],
        },
        {
          grid: [
            ["square", "circle", "square"],
            ["circle", "square", "circle"],
            ["square", "circle", "triangle"],
          ],
        },
        {
          grid: [
            ["square", "circle", "square"],
            ["circle", "square", "circle"],
            ["square", "circle", "diamond"],
          ],
        },
      ],
    },
  },
];
