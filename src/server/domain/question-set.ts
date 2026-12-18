import type { PublicQuestion, QuestionDomain, QuestionVisual } from "../../shared/types.js";

export interface Question {
  id: string;
  domain: QuestionDomain;
  prompt: string;
  options: [string, string, string, string];
  correctOption: number;
  explanation: string;
  /**
   * Item difficulty on a logit scale. Higher values are harder. This is an
   * expert-set parameter used by the IRT-style estimator and is never sent to
   * the browser.
   */
  difficulty: number;
  visual?: QuestionVisual;
}

export interface QuestionSet {
  id: string;
  title: string;
  description: string;
  domains: Record<QuestionDomain, string>;
  questions: Question[];
}

export function toPublicQuestion(question: Question): PublicQuestion {
  const publicQuestion: PublicQuestion = {
    id: question.id,
    domain: question.domain,
    prompt: question.prompt,
    options: [...question.options],
  };

  if (question.visual) {
    publicQuestion.visual = structuredClone(question.visual);
  }

  return publicQuestion;
}
