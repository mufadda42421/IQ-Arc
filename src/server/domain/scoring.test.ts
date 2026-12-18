import { describe, expect, it } from "vitest";
import {
  ConfigurationError,
  UnknownQuestionError,
  scoreAttempt,
  type AnswerInput,
} from "./scoring.js";
import type { QuestionSet } from "./question-set.js";
import {
  makeQuestionSet,
  twoQuestionSet,
  withUniformDifficulty,
} from "../../../tests/fixtures/question-set.js";

function scoreFixture(questionSet: QuestionSet, correctCount?: number) {
  const answers: AnswerInput[] = questionSet.questions.map((question, index) => ({
    questionId: question.id,
    selectedOption:
      correctCount === undefined || index < correctCount
        ? question.correctOption
        : (question.correctOption + 1) % 4,
  }));

  return scoreAttempt({
    attemptId: "550e8400-e29b-41d4-a716-446655440000",
    questionSetId: questionSet.id,
    answers,
    questionSet,
    completedAt: new Date("2026-12-17T12:00:00.000Z"),
  });
}

function withDifficulties(difficulties: number[]): QuestionSet {
  const base = makeQuestionSet();
  return {
    ...base,
    questions: base.questions.slice(0, difficulties.length).map((question, index) => ({
      ...question,
      difficulty: difficulties[index]!,
    })),
  };
}

describe("scoreAttempt", () => {
  it("scores all correct answers as 100 with a high ability estimate and range", () => {
    const questionSet = makeQuestionSet();
    const result = scoreFixture(questionSet);

    expect(result.correctCount).toBe(24);
    expect(result.total).toBe(24);
    expect(result.score).toBe(100);
    expect(result.estimatedIq).toBe(141);
    expect(result.iqRange).toEqual({ low: 124, high: 145 });
    expect(result.iqStandardError).toBe(8.7);
    expect(result.percentile).toBe(99);
    expect(result.domainBreakdown).toHaveLength(4);
  });

  it("scores all wrong answers as 0 and keeps the estimate above the floor in a range", () => {
    const questionSet = makeQuestionSet();
    const result = scoreFixture(questionSet, 0);

    expect(result.correctCount).toBe(0);
    expect(result.score).toBe(0);
    expect(result.estimatedIq).toBe(74);
    expect(result.iqRange).toEqual({ low: 55, high: 93 });
    expect(result.iqStandardError).toBe(9.6);
    expect(result.percentile).toBe(4);
  });

  it("counts omitted answers as incorrect and rounds partial scores", () => {
    const questionSet = makeQuestionSet();
    const answers: AnswerInput[] = questionSet.questions.slice(0, 9).map((question) => ({
      questionId: question.id,
      selectedOption: question.correctOption,
    }));

    const result = scoreAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440002",
      questionSetId: questionSet.id,
      answers,
      questionSet,
      completedAt: new Date("2026-12-17T12:00:00.000Z"),
    });

    expect(result.correctCount).toBe(9);
    expect(result.total).toBe(24);
    expect(result.score).toBe(38);
    expect(result.estimatedIq).toBe(92);
    expect(result.iqRange).toEqual({ low: 73, high: 112 });
    expect(result.iqStandardError).toBe(9.9);
    expect(result.percentile).toBe(30);
  });

  it("maps a half-correct run to near the population center with uncertainty", () => {
    const questionSet = makeQuestionSet();
    const result = scoreFixture(questionSet, 12);

    expect(result.estimatedIq).toBe(101);
    expect(result.percentile).toBe(53);
    expect(result.iqRange).toEqual({ low: 84, high: 119 });
    expect(result.iqStandardError).toBe(9);
  });

  it("corrects for four-option guessing so chance-level performance is below average", () => {
    const questionSet = withUniformDifficulty(makeQuestionSet(), 0);
    const result = scoreFixture(questionSet, 6);

    expect(result.score).toBe(25);
    expect(result.estimatedIq).toBe(76);
    expect(result.percentile).toBe(5);
    expect(result.iqRange).toEqual({ low: 58, high: 93 });
  });

  it("uses item difficulty when comparing patterns with the same number of correct answers", () => {
    const questionSet = withDifficulties([-1.5, -0.5, 0.5, 1.5]);
    const easierPattern: AnswerInput[] = questionSet.questions.map((question, index) => ({
      questionId: question.id,
      selectedOption: index < 2 ? question.correctOption : (question.correctOption + 1) % 4,
    }));
    const harderPattern: AnswerInput[] = questionSet.questions.map((question, index) => ({
      questionId: question.id,
      selectedOption: index >= 2 ? question.correctOption : (question.correctOption + 1) % 4,
    }));

    const easierResult = scoreAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440010",
      questionSetId: questionSet.id,
      answers: easierPattern,
      questionSet,
      completedAt: new Date("2026-12-17T12:00:00.000Z"),
    });
    const harderResult = scoreAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440011",
      questionSetId: questionSet.id,
      answers: harderPattern,
      questionSet,
      completedAt: new Date("2026-12-17T12:00:00.000Z"),
    });

    expect(easierResult.correctCount).toBe(2);
    expect(harderResult.correctCount).toBe(2);
    expect(easierResult.estimatedIq).toBe(98);
    expect(harderResult.estimatedIq).toBe(90);
    expect(easierResult.estimatedIq).not.toBe(harderResult.estimatedIq);
  });

  it("reports a wider confidence range for a short test than for a full test", () => {
    const shortResult = scoreFixture(twoQuestionSet);
    const fullResult = scoreFixture(makeQuestionSet());

    expect(shortResult.correctCount).toBe(2);
    expect(shortResult.estimatedIq).toBe(107);
    expect(shortResult.percentile).toBe(68);
    expect(shortResult.iqRange).toEqual({ low: 80, high: 134 });
    expect(shortResult.iqStandardError).toBe(14);

    expect(shortResult.iqRange.high - shortResult.iqRange.low).toBeGreaterThan(
      fullResult.iqRange.high - fullResult.iqRange.low,
    );
    expect(shortResult.iqStandardError).toBeGreaterThan(fullResult.iqStandardError);
  });

  it("scores a half-correct short test using both item difficulties", () => {
    const answers: AnswerInput[] = [
      {
        questionId: twoQuestionSet.questions[0]!.id,
        selectedOption: twoQuestionSet.questions[0]!.correctOption,
      },
      {
        questionId: twoQuestionSet.questions[1]!.id,
        selectedOption: (twoQuestionSet.questions[1]!.correctOption + 1) % 4,
      },
    ];

    const result = scoreAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440012",
      questionSetId: twoQuestionSet.id,
      answers,
      questionSet: twoQuestionSet,
      completedAt: new Date("2026-12-17T12:00:00.000Z"),
    });

    expect(result.estimatedIq).toBe(98);
    expect(result.percentile).toBe(44);
    expect(result.iqRange).toEqual({ low: 72, high: 124 });
    expect(result.iqStandardError).toBe(13.3);
  });

  it.each([
    ["all correct", 24, 141, 99],
    ["all wrong", 0, 74, 4],
    ["partial", 18, 119, 90],
  ])(
    "keeps the %s confidence range ordered and inside the reporting bounds",
    (_label, correctCount, expectedIq, expectedPercentile) => {
      const result = scoreFixture(makeQuestionSet(), correctCount);

      expect(result.estimatedIq).toBe(expectedIq);
      expect(result.percentile).toBe(expectedPercentile);
      expect(result.iqRange.low).toBeLessThanOrEqual(result.estimatedIq);
      expect(result.iqRange.high).toBeGreaterThanOrEqual(result.estimatedIq);
      expect(result.iqRange.low).toBeGreaterThanOrEqual(55);
      expect(result.iqRange.high).toBeLessThanOrEqual(145);
      expect(result.iqStandardError).toBeGreaterThan(0);
    },
  );

  it("rejects unknown question identifiers", () => {
    const questionSet = makeQuestionSet();

    expect(() =>
      scoreAttempt({
        attemptId: "550e8400-e29b-41d4-a716-446655440004",
        questionSetId: questionSet.id,
        answers: [{ questionId: "missing", selectedOption: 0 }],
        questionSet,
        completedAt: new Date("2026-12-17T12:00:00.000Z"),
      }),
    ).toThrow(UnknownQuestionError);
  });

  it("fails safely when the question bank is empty", () => {
    expect(() =>
      scoreAttempt({
        attemptId: "550e8400-e29b-41d4-a716-446655440005",
        questionSetId: "empty",
        answers: [],
        questionSet: { ...makeQuestionSet("empty"), questions: [] },
        completedAt: new Date("2026-12-17T12:00:00.000Z"),
      }),
    ).toThrow(ConfigurationError);
  });

  it("does not mutate the question set or submitted answers", () => {
    const questionSet = makeQuestionSet();
    const answers: AnswerInput[] = [
      { questionId: questionSet.questions[0]!.id, selectedOption: 0 },
    ];
    const questionSetSnapshot = structuredClone(questionSet);
    const answersSnapshot = structuredClone(answers);

    scoreAttempt({
      attemptId: "550e8400-e29b-41d4-a716-446655440006",
      questionSetId: questionSet.id,
      answers,
      questionSet,
      completedAt: new Date("2026-12-17T12:00:00.000Z"),
    });

    expect(questionSet).toEqual(questionSetSnapshot);
    expect(answers).toEqual(answersSnapshot);
  });
});
