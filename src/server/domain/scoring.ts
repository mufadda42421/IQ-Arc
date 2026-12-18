import type {
  AttemptResult,
  DomainBreakdown,
  IqRange,
  QuestionDomain,
} from "../../shared/types.ts";
import type { QuestionSet } from "./question-set.ts";

export interface AnswerInput {
  questionId: string;
  selectedOption: number;
}

export interface ScoreAttemptInput {
  attemptId: string;
  questionSetId: string;
  answers: AnswerInput[];
  questionSet: QuestionSet;
  completedAt: Date;
}

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigurationError";
  }
}

export class UnknownQuestionError extends Error {
  constructor(questionId: string) {
    super(`Unknown question: ${questionId}`);
    this.name = "UnknownQuestionError";
  }
}

const MIN_ESTIMATED_IQ = 55;
const MAX_ESTIMATED_IQ = 145;
const POPULATION_MEAN_IQ = 100;
const POPULATION_SD_IQ = 15;

// Every item has four options, so a blind guess succeeds 25% of the time.
const GUESSING_PROBABILITY = 0.25;
// Standard normal prior keeps short tests and extreme patterns stable.
const ABILITY_PRIOR_SD = 1;
const ABILITY_GRID_MIN = -5;
const ABILITY_GRID_STEP = 0.05;
const ABILITY_GRID_POINTS = 201;
// Two-sided 95% normal interval.
const CONFIDENCE_Z = 1.96;

interface ItemResponse {
  correct: boolean;
  difficulty: number;
}

export function scoreAttempt(input: ScoreAttemptInput): AttemptResult {
  const { questionSet } = input;
  if (questionSet.questions.length === 0) {
    throw new ConfigurationError("The active question set is empty");
  }

  const questionsById = new Map(questionSet.questions.map((question) => [question.id, question]));
  const answersByQuestionId = new Map(
    input.answers.map((answer) => [answer.questionId, answer.selectedOption]),
  );

  for (const answer of input.answers) {
    if (!questionsById.has(answer.questionId)) {
      throw new UnknownQuestionError(answer.questionId);
    }
  }

  let correctCount = 0;
  const countsByDomain = new Map<QuestionDomain, { correct: number; total: number }>();
  const responses: ItemResponse[] = [];

  for (const question of questionSet.questions) {
    const counts = countsByDomain.get(question.domain) ?? { correct: 0, total: 0 };
    const selectedOption = answersByQuestionId.get(question.id);
    const correct = selectedOption === question.correctOption;

    responses.push({ correct, difficulty: question.difficulty });
    if (correct) {
      correctCount += 1;
      counts.correct += 1;
    }

    counts.total += 1;
    countsByDomain.set(question.domain, counts);
  }

  const total = questionSet.questions.length;
  const score = Math.round((correctCount * 100) / total);
  const ability = estimateAbility(responses);
  const rawIq = POPULATION_MEAN_IQ + POPULATION_SD_IQ * ability.mean;
  const rawStandardError = POPULATION_SD_IQ * ability.standardDeviation;
  const estimatedIq = clamp(Math.round(rawIq), MIN_ESTIMATED_IQ, MAX_ESTIMATED_IQ);
  const iqRange: IqRange = {
    low: clamp(
      Math.round(rawIq - CONFIDENCE_Z * rawStandardError),
      MIN_ESTIMATED_IQ,
      MAX_ESTIMATED_IQ,
    ),
    high: clamp(
      Math.round(rawIq + CONFIDENCE_Z * rawStandardError),
      MIN_ESTIMATED_IQ,
      MAX_ESTIMATED_IQ,
    ),
  };
  const iqStandardError = Math.round(rawStandardError * 10) / 10;
  const percentile = clamp(Math.round(normalCdf(ability.mean) * 100), 1, 99);

  const domainBreakdown: DomainBreakdown[] = [...countsByDomain.entries()].map(
    ([domain, counts]) => ({
      domain,
      correct: counts.correct,
      total: counts.total,
      percentage: Math.round((counts.correct * 100) / counts.total),
    }),
  );

  return {
    attemptId: input.attemptId,
    questionSetId: input.questionSetId,
    score,
    correctCount,
    total,
    estimatedIq,
    iqRange,
    iqStandardError,
    percentile,
    completedAt: input.completedAt.toISOString(),
    domainBreakdown,
  };
}

/**
 * Estimates ability with a 3-parameter-logistic (3PL) likelihood using fixed
 * unit discrimination and four-option guessing, combined with a standard
 * normal prior. The posterior is evaluated on a fixed grid so results are
 * deterministic and independent of floating-point optimizer tolerances.
 */
function estimateAbility(responses: ItemResponse[]): {
  mean: number;
  standardDeviation: number;
} {
  const thetas: number[] = [];
  const logPosteriors: number[] = [];

  for (let index = 0; index < ABILITY_GRID_POINTS; index += 1) {
    const theta = ABILITY_GRID_MIN + index * ABILITY_GRID_STEP;
    let logPosterior = -0.5 * (theta / ABILITY_PRIOR_SD) ** 2;

    for (const response of responses) {
      const probability = correctProbability(theta, response.difficulty);
      logPosterior += Math.log(response.correct ? probability : 1 - probability);
    }

    thetas.push(theta);
    logPosteriors.push(logPosterior);
  }

  const maxLogPosterior = Math.max(...logPosteriors);
  const weights = logPosteriors.map((logPosterior) => Math.exp(logPosterior - maxLogPosterior));
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const mean = thetas.reduce((sum, theta, index) => sum + theta * weights[index]!, 0) / totalWeight;
  const variance =
    thetas.reduce((sum, theta, index) => sum + (theta - mean) ** 2 * weights[index]!, 0) /
    totalWeight;

  return { mean, standardDeviation: Math.sqrt(Math.max(0, variance)) };
}

function correctProbability(theta: number, difficulty: number): number {
  return GUESSING_PROBABILITY + (1 - GUESSING_PROBABILITY) / (1 + Math.exp(-(theta - difficulty)));
}

export function normalCdf(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const absoluteValue = Math.abs(value);
  const scaled = absoluteValue / Math.sqrt(2);
  const factor = 1 / (1 + 0.3275911 * scaled);
  const polynomial =
    ((((1.061405429 * factor - 1.453152027) * factor + 1.421413741) * factor - 0.284496736) *
      factor +
      0.254829592) *
    factor;
  const errorFunction = sign * (1 - polynomial * Math.exp(-scaled * scaled));
  return 0.5 * (1 + errorFunction);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}
