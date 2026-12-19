import type { Question } from "../../domain/question-set.js";

export const numericalQuestions: Question[] = [
  {
    id: "q13",
    domain: "numerical",
    prompt: "What is the value of x if 3x + 7 = 37?",
    options: ["8", "9", "10", "11"],
    correctOption: 2,
    explanation: "Subtracting 7 gives 3x = 30, so x = 10.",
    difficulty: -0.5,
  },
  {
    id: "q14",
    domain: "numerical",
    prompt: "An arithmetic progression begins 7, 18, 29, 40, ... What is its fifth term?",
    options: ["40", "44", "49", "51"],
    correctOption: 3,
    explanation: "The common difference is 11, so the fifth term is 40 + 11 = 51.",
    difficulty: 0.5,
  },
  {
    id: "q15",
    domain: "numerical",
    prompt: "A price of $80 rises by 25% and then falls by 25%. What is the final price?",
    options: ["$75", "$70", "$80", "$85"],
    correctOption: 0,
    explanation: "After the increase, the price is $100. A 25% decrease then gives $75.",
    difficulty: 1.0,
  },
  {
    id: "q16",
    domain: "numerical",
    prompt: "What is the smaller angle between the hands of an analog clock at exactly 3:00?",
    options: ["60 degrees", "90 degrees", "120 degrees", "180 degrees"],
    correctOption: 1,
    explanation: "The hands are three hour positions apart, or 90 degrees.",
    difficulty: 0,
  },
  {
    id: "q17",
    domain: "numerical",
    prompt:
      "If three workers complete a job in six days, working at equal constant rates, how many days would four workers take?",
    options: ["3", "4", "5", "4.5"],
    correctOption: 3,
    explanation: "The job requires 18 worker-days. Four workers need 18 ÷ 4 = 4.5 days.",
    difficulty: 1.25,
  },
  {
    id: "q18",
    domain: "numerical",
    prompt: "Two fair coins are tossed. What is the probability that they show the same face?",
    options: ["1/4", "1/3", "1/2", "3/4"],
    correctOption: 2,
    explanation: "Two of the four equally likely outcomes show the same face.",
    difficulty: 1.75,
  },
];
