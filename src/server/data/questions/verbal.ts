import type { Question } from "../../domain/question-set.js";

export const verbalQuestions: Question[] = [
  {
    id: "q07",
    domain: "verbal",
    prompt: "Bird is to nest as bee is to what?",
    options: ["Burrow", "Den", "Hive", "Nest"],
    correctOption: 2,
    explanation: "A hive is the structure in which bees live.",
    difficulty: -0.75,
  },
  {
    id: "q08",
    domain: "verbal",
    prompt: "Cautious is to rash as prudent is to what?",
    options: ["Careful", "Cautious", "Timid", "Reckless"],
    correctOption: 3,
    explanation: "Reckless is the opposite of prudent.",
    difficulty: 1.0,
  },
  {
    id: "q09",
    domain: "verbal",
    prompt: "Someone described as parsimonious is most likely to do what?",
    options: [
      "Give away every possession",
      "Use money sparingly",
      "Invest without risk",
      "Reject every useful gift",
    ],
    correctOption: 1,
    explanation: "Parsimonious means careful and restrained in the use of money or resources.",
    difficulty: 2.25,
  },
  {
    id: "q10",
    domain: "verbal",
    prompt: "In the phrase ‘a vexing problem,’ what does ‘vexing’ most nearly mean?",
    options: ["Difficult to solve or deal with", "Easy to solve", "Temporary", "Pleasing"],
    correctOption: 0,
    explanation: "Vexing means presenting a troublesome challenge.",
    difficulty: 1.25,
  },
  {
    id: "q11",
    domain: "verbal",
    prompt:
      "Which sentence means the same as ‘The project was completed ahead of schedule’?",
    options: [
      "The project was delayed until next year",
      "The project required more time than planned",
      "The project finished earlier than planned",
      "The project was cancelled",
    ],
    correctOption: 2,
    explanation: "Completing something ahead of schedule means finishing it earlier than planned.",
    difficulty: -0.25,
  },
  {
    id: "q12",
    domain: "verbal",
    prompt: "Fluent is to language as graceful is to what?",
    options: ["Music", "Speech", "Movement", "Sport"],
    correctOption: 2,
    explanation: "A person can be fluent in language and graceful in movement.",
    difficulty: 1.5,
  },
];
