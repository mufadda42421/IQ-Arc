export const QUESTION_DOMAINS = ["logical", "verbal", "numerical", "spatial"] as const;

export type QuestionDomain = (typeof QUESTION_DOMAINS)[number];

export const SPATIAL_SYMBOLS = [
  "circle",
  "square",
  "triangle",
  "diamond",
  "arrowUp",
  "arrowRight",
  "arrowDown",
  "arrowLeft",
  "dot",
  "cross",
  "lineUp",
  "lineRight",
  "lineDown",
  "lineLeft",
  "star",
] as const;

export type SpatialSymbol = (typeof SPATIAL_SYMBOLS)[number];

export interface RotationVisual {
  kind: "rotation";
  symbol: SpatialSymbol;
  degrees: 0 | 90 | 180 | 270;
  clockwise: boolean;
}

export interface MatrixVisual {
  kind: "matrix";
  grid: Array<Array<SpatialSymbol | null>>;
  missing: { row: number; col: number };
  options: Array<{ grid: Array<Array<SpatialSymbol | null>> }>;
}

export type QuestionVisual = RotationVisual | MatrixVisual;

export interface PublicQuestion {
  id: string;
  domain: QuestionDomain;
  prompt: string;
  options: [string, string, string, string];
  visual?: QuestionVisual;
}

export interface PublicQuestionSet {
  questionSetId: string;
  title: string;
  description: string;
  questionCount: number;
  domains: Record<QuestionDomain, string>;
  questions: PublicQuestion[];
}

export interface DomainBreakdown {
  domain: QuestionDomain;
  correct: number;
  total: number;
  percentage: number;
}

export interface IqRange {
  low: number;
  high: number;
}

export interface AttemptResult {
  attemptId: string;
  questionSetId: string;
  score: number;
  correctCount: number;
  total: number;
  estimatedIq: number;
  iqRange: IqRange;
  iqStandardError: number;
  percentile: number;
  completedAt: string;
  domainBreakdown: DomainBreakdown[];
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    retryable?: boolean;
    details?: Array<{ field: string; message: string }>;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
