import { useEffect, useMemo, useRef, useState } from "react";
import type { PublicQuestion } from "../../../shared/types.js";
import { QuestionVisual } from "../questions/QuestionVisual.js";

export type QuizQuestion = PublicQuestion;

export interface QuizProps {
  questions: QuizQuestion[];
  initialAnswers?: Record<string, number>;
  onSubmit: (answers: Record<string, number>) => void | Promise<void>;
  submitting?: boolean;
  submitError?: string | null;
  onAnswersChange?: (answers: Record<string, number>) => void;
}

const domainLabels: Record<PublicQuestion["domain"], string> = {
  logical: "Logical reasoning",
  verbal: "Verbal reasoning",
  numerical: "Numerical reasoning",
  spatial: "Spatial reasoning",
};

export function Quiz({
  questions,
  initialAnswers = {},
  onSubmit,
  submitting = false,
  submitError = null,
  onAnswersChange,
}: QuizProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>(initialAnswers);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const currentQuestion = questions[currentIndex];
  const selectedOption = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isLastQuestion = currentIndex === questions.length - 1;
  const progress = useMemo(
    () => (questions.length === 0 ? 0 : Math.round((currentIndex / questions.length) * 100)),
    [currentIndex, questions.length],
  );

  useEffect(() => {
    headingRef.current?.focus();
  }, [currentIndex]);

  if (!currentQuestion) {
    return (
      <section className="quiz-empty" aria-labelledby="quiz-empty-title">
        <h2 id="quiz-empty-title">No questions are available</h2>
        <p>Please refresh the page and try again.</p>
      </section>
    );
  }

  const activeQuestion = currentQuestion;

  function selectAnswer(optionIndex: number): void {
    const nextAnswers = {
      ...answers,
      [activeQuestion.id]: optionIndex,
    };
    setAnswers(nextAnswers);
    onAnswersChange?.(nextAnswers);
  }

  function continueToNextQuestion(): void {
    if (selectedOption === undefined) {
      return;
    }
    if (isLastQuestion) {
      void onSubmit(answers);
      return;
    }
    setCurrentIndex((index) => index + 1);
  }

  return (
    <section className="quiz-shell" aria-label="IQ test">
      <header className="quiz-header">
        <div className="quiz-progress-copy">
          <span>
            Question {currentIndex + 1} of {questions.length}
          </span>
          <span>{progress}% complete</span>
        </div>
        <div
          className="quiz-progress-track"
          role="progressbar"
          aria-label="Test progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
      </header>

      <div className="quiz-question">
        <p className="eyebrow">{domainLabels[currentQuestion.domain]}</p>
        <h1 ref={headingRef} tabIndex={-1}>
          {currentQuestion.prompt}
        </h1>

        {currentQuestion.visual ? <QuestionVisual visual={currentQuestion.visual} /> : null}

        <fieldset
          className="answer-list"
          role="radiogroup"
          aria-label={`Question ${currentIndex + 1} of ${questions.length}`}
        >
          <legend className="sr-only">Choose one answer</legend>
          {currentQuestion.options.map((option, optionIndex) => {
            const optionId = `${currentQuestion.id}-option-${optionIndex}`;
            const isSelected = selectedOption === optionIndex;

            return (
              <label
                className={`answer-option${isSelected ? " is-selected" : ""}`}
                htmlFor={optionId}
                key={option}
              >
                <input
                  id={optionId}
                  name={`question-${currentQuestion.id}`}
                  type="radio"
                  value={optionIndex}
                  checked={isSelected}
                  onChange={() => selectAnswer(optionIndex)}
                />
                <span className="answer-letter" aria-hidden="true">
                  {String.fromCharCode(65 + optionIndex)}
                </span>
                <span className="answer-copy">{option}</span>
              </label>
            );
          })}
        </fieldset>

        {submitError ? (
          <p className="inline-alert" role="alert">
            {submitError}
          </p>
        ) : null}
      </div>

      <footer className="quiz-actions">
        <button
          className="button button-quiet"
          type="button"
          onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))}
          disabled={currentIndex === 0 || submitting}
        >
          Back
        </button>
        <button
          className="button button-primary"
          type="button"
          onClick={continueToNextQuestion}
          disabled={selectedOption === undefined || submitting}
        >
          {submitting ? "Scoring…" : isLastQuestion ? "See my result" : "Continue"}
        </button>
      </footer>
    </section>
  );
}
