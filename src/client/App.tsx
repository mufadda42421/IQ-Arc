import { useCallback, useEffect, useRef, useState } from "react";
import type { AttemptResult, PublicQuestionSet } from "../shared/types.js";
import { ApiError, fetchQuestionSet, submitAttempt } from "./api.js";
import { Quiz } from "./features/quiz/Quiz.js";
import { Result } from "./features/results/Result.js";
import {
  clearSessionState,
  loadSessionState,
  saveSessionState,
  type StoredQuizState,
} from "./session.js";

type AppView =
  | { phase: "intro" }
  | { phase: "loading" }
  | {
      phase: "quiz";
      questionSet: PublicQuestionSet;
      attemptId: string;
      answers: Record<string, number>;
    }
  | { phase: "result"; result: AttemptResult }
  | { phase: "error"; message: string };

function getInitialView(): AppView {
  const stored = loadSessionState();
  if (stored?.phase === "result") {
    return { phase: "result", result: stored.result };
  }
  if (stored?.phase === "quiz") {
    return { phase: "loading" };
  }
  return { phase: "intro" };
}

export function App() {
  const [view, setView] = useState<AppView>(getInitialView);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const initializationStarted = useRef(false);

  const fetchQuizView = useCallback(async (restore?: StoredQuizState): Promise<AppView> => {
    try {
      const questionSet = await fetchQuestionSet();
      if (restore && restore.questionSetId === questionSet.questionSetId) {
        saveSessionState(restore);
        return {
          phase: "quiz",
          questionSet,
          attemptId: restore.attemptId,
          answers: restore.answers,
        };
      }

      const freshQuiz: StoredQuizState = {
        phase: "quiz",
        questionSetId: questionSet.questionSetId,
        attemptId: crypto.randomUUID(),
        answers: {},
      };
      saveSessionState(freshQuiz);
      return {
        phase: "quiz",
        questionSet,
        attemptId: freshQuiz.attemptId,
        answers: freshQuiz.answers,
      };
    } catch (error) {
      return {
        phase: "error",
        message:
          error instanceof ApiError
            ? error.message
            : "The test could not be loaded. Check your connection and try again.",
      };
    }
  }, []);

  useEffect(() => {
    if (initializationStarted.current) {
      return;
    }
    initializationStarted.current = true;

    const stored = loadSessionState();
    if (stored?.phase === "quiz") {
      void fetchQuizView(stored).then((nextView) => setView(nextView));
    }
  }, [fetchQuizView]);

  async function handleSubmit(answers: Record<string, number>): Promise<void> {
    if (view.phase !== "quiz" || submitting) {
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitAttempt({
        attemptId: view.attemptId,
        questionSetId: view.questionSet.questionSetId,
        answers,
      });
      setView({ phase: "result", result });
      saveSessionState({ phase: "result", result });
    } catch (error) {
      setSubmitError(
        error instanceof ApiError
          ? error.message
          : "We could not score your test. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function beginQuizLoad(): void {
    setSubmitError(null);
    setView({ phase: "loading" });
    void fetchQuizView().then((nextView) => setView(nextView));
  }

  function handleStart(): void {
    beginQuizLoad();
  }

  function handleRetry(): void {
    beginQuizLoad();
  }

  function handleRestart(): void {
    clearSessionState();
    beginQuizLoad();
  }

  return (
    <div className="app-shell">
      <SiteHeader compact={view.phase !== "intro"} />
      <main>
        {view.phase === "intro" ? <Home onStart={handleStart} /> : null}
        {view.phase === "loading" ? <LoadingState /> : null}
        {view.phase === "error" ? (
          <ErrorState message={view.message} onRetry={handleRetry} />
        ) : null}
        {view.phase === "quiz" ? (
          <Quiz
            questions={view.questionSet.questions}
            initialAnswers={view.answers}
            onSubmit={handleSubmit}
            submitting={submitting}
            submitError={submitError}
            onAnswersChange={(answers) => {
              if (view.phase !== "quiz") {
                return;
              }
              setView({ ...view, answers });
              saveSessionState({
                phase: "quiz",
                questionSetId: view.questionSet.questionSetId,
                attemptId: view.attemptId,
                answers,
              });
            }}
          />
        ) : null}
        {view.phase === "result" ? <Result result={view.result} onRestart={handleRestart} /> : null}
      </main>
      {view.phase === "intro" ? <SiteFooter /> : null}
    </div>
  );
}

function SiteHeader({ compact }: { compact: boolean }) {
  return (
    <header className={`site-header${compact ? " site-header--compact" : ""}`}>
      <a className="brand" href="/" aria-label="IQ Arc home">
        <span className="brand-mark" aria-hidden="true">
          IQ
        </span>
        <span className="brand-word">Arc</span>
      </a>
      <div className="header-note">
        <span className="status-dot" aria-hidden="true" />
        Free test · No account
      </div>
    </header>
  );
}

function Home({ onStart }: { onStart: () => void }) {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow eyebrow--accent">24 questions · about 8 minutes</p>
          <h1 id="hero-title">Measure the shape of your reasoning.</h1>
          <p className="hero-lede">
            A focused IQ-style test across logic, language, numbers, and spatial thinking. See your
            score immediately—no sign-up, no waiting.
          </p>
          <div className="hero-actions">
            <button className="button button-primary button-large" type="button" onClick={onStart}>
              Start the free test
            </button>
            <p className="button-note">
              <span aria-hidden="true">✓</span> No account needed <span aria-hidden="true">✓</span>{" "}
              Instant result
            </p>
          </div>
        </div>

        <div className="hero-instrument" aria-label="Example result card">
          <div className="instrument-topline">
            <span>Reasoning profile</span>
            <span>Sample</span>
          </div>
          <div className="instrument-score">
            <div className="instrument-orbit">
              <span>112</span>
              <small>estimated IQ</small>
            </div>
            <div className="instrument-bars" aria-hidden="true">
              <i style={{ height: "72%" }} />
              <i style={{ height: "88%" }} />
              <i style={{ height: "61%" }} />
              <i style={{ height: "79%" }} />
            </div>
          </div>
          <div className="instrument-footer">
            <span>Logic</span>
            <span>Verbal</span>
            <span>Number</span>
            <span>Spatial</span>
          </div>
        </div>
      </section>

      <section className="proof-strip" aria-label="Test features">
        <p>
          <strong>Free</strong> Every score and breakdown stays free.
        </p>
        <p>
          <strong>Private</strong> No account or marketing list.
        </p>
        <p>
          <strong>Fair</strong> Balanced questions across four domains.
        </p>
      </section>

      <section className="method-section" aria-labelledby="method-title">
        <div>
          <p className="eyebrow">The test</p>
          <h2 id="method-title">One clean measure. Four useful signals.</h2>
        </div>
        <div className="method-grid">
          <article>
            <span>01</span>
            <h3>Answer at your pace</h3>
            <p>Move backward, think quietly, and submit when you are ready.</p>
          </article>
          <article>
            <span>02</span>
            <h3>Server-scored</h3>
            <p>Your result is calculated from the server answer key—not a browser estimate.</p>
          </article>
          <article>
            <span>03</span>
            <h3>Instant breakdown</h3>
            <p>See your overall score, percentile estimate, and each reasoning domain.</p>
          </article>
        </div>
      </section>
    </>
  );
}

function LoadingState() {
  return (
    <section className="state-panel" aria-live="polite" aria-busy="true">
      <span className="state-loader" aria-hidden="true" />
      <p className="eyebrow">Preparing your test</p>
      <h1>Loading the question set…</h1>
      <p>This should only take a moment.</p>
    </section>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <section className="state-panel" aria-labelledby="error-title">
      <p className="eyebrow eyebrow--accent">Connection interrupted</p>
      <h1 id="error-title">The test could not start.</h1>
      <p>{message}</p>
      <button className="button button-primary" type="button" onClick={onRetry}>
        Try again
      </button>
    </section>
  );
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>IQ Arc</p>
      <p>Educational estimate · Not a clinical assessment</p>
      <p>© {new Date().getFullYear()}</p>
    </footer>
  );
}
