import { useState, type FormEvent } from "react";
import type { AttemptResult, QuestionDomain } from "../../../shared/types.js";
import {
  CERTIFICATE_MAX_NAME_LENGTH,
  downloadCertificate,
  normalizeCertificateName,
  validateCertificateName,
} from "./certificate.js";

export type ResultViewModel = AttemptResult;

export interface ResultProps {
  result: ResultViewModel;
  onRestart?: () => void;
}

const domainLabels: Record<QuestionDomain, string> = {
  logical: "Logical reasoning",
  verbal: "Verbal reasoning",
  numerical: "Numerical reasoning",
  spatial: "Spatial reasoning",
};

export function Result({ result, onRestart }: ResultProps) {
  const [name, setName] = useState("");
  const [certificateError, setCertificateError] = useState<string | null>(null);
  const [downloadedFilename, setDownloadedFilename] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const previewName = normalizeCertificateName(name);

  function handleNameChange(nextName: string): void {
    setName(nextName);
    setCertificateError(null);
    setDownloadedFilename(null);
  }

  async function handleCertificateDownload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const validation = validateCertificateName(name);
    if (!validation.ok) {
      setCertificateError(validation.error);
      setDownloadedFilename(null);
      return;
    }

    setCertificateError(null);
    setDownloadedFilename(null);
    setDownloading(true);
    try {
      const filename = await downloadCertificate({ name: validation.name, result });
      setDownloadedFilename(filename);
    } catch {
      setCertificateError(
        "We could not create the certificate in this browser. Try another browser or take a screenshot of your result.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="result-shell" aria-labelledby="result-title">
      <header className="result-header">
        <div>
          <p className="eyebrow">Complete · Instant report</p>
          <h1 id="result-title">Your result</h1>
          <p className="result-summary">
            {result.correctCount} of {result.total} correct
          </p>
        </div>

        <div
          className="score-orbit"
          role="img"
          aria-label={`Estimated IQ ${result.estimatedIq}, 95% confidence range ${result.iqRange.low} to ${result.iqRange.high}`}
        >
          <div className="score-orbit__inner" aria-hidden="true">
            <span className="score-orbit__value">{result.estimatedIq}</span>
            <span className="score-orbit__label">estimated IQ</span>
            <span className="score-orbit__range">
              95% range {result.iqRange.low}–{result.iqRange.high}
            </span>
          </div>
        </div>
      </header>

      <div className="result-metrics">
        <div className="metric metric-primary">
          <span className="metric-label">Accuracy score</span>
          <strong className="metric-value">{result.score} / 100</strong>
        </div>
        <div className="metric">
          <span className="metric-label">Percentile</span>
          <strong className="metric-value">{result.percentile}th</strong>
        </div>
        <div className="metric">
          <span className="metric-label">Correct</span>
          <strong className="metric-value">
            {result.correctCount} / {result.total}
          </strong>
        </div>
      </div>

      <div className="result-section">
        <div className="section-heading">
          <p className="eyebrow">Four signals</p>
          <h2>Reasoning profile</h2>
        </div>
        <div className="domain-grid">
          {result.domainBreakdown.map((breakdown) => (
            <article className="domain-row" key={breakdown.domain}>
              <div className="domain-row__header">
                <h3>{domainLabels[breakdown.domain]}</h3>
                <span>
                  {breakdown.correct}/{breakdown.total}
                </span>
              </div>
              <div
                className="domain-meter"
                role="progressbar"
                aria-label={`${domainLabels[breakdown.domain]} ${breakdown.percentage}%`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={breakdown.percentage}
              >
                <span style={{ width: `${breakdown.percentage}%` }} />
              </div>
              <span className="domain-percentage">{breakdown.percentage}%</span>
            </article>
          ))}
        </div>
      </div>

      <div className="result-section certificate-panel">
        <div>
          <p className="eyebrow">Downloadable</p>
          <h2>Keep a certificate of your result</h2>
          <p className="certificate-panel__intro">
            Add your name and download a high-resolution PNG certificate of this attempt. It is
            generated in your browser and stays on your device.
          </p>

          <form onSubmit={(event) => void handleCertificateDownload(event)} noValidate>
            <label htmlFor="certificate-name">Name on certificate</label>
            <input
              id="certificate-name"
              name="certificateName"
              type="text"
              autoComplete="name"
              placeholder="Ada Lovelace"
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              aria-describedby={
                certificateError ? "certificate-name-error" : "certificate-name-hint"
              }
            />
            {certificateError ? (
              <p className="inline-alert" id="certificate-name-error" role="alert">
                {certificateError}
              </p>
            ) : (
              <p className="certificate-hint" id="certificate-name-hint">
                First and last name, up to {CERTIFICATE_MAX_NAME_LENGTH} characters.
              </p>
            )}
            {downloadedFilename ? (
              <p className="inline-success" role="status">
                Downloaded {downloadedFilename}
              </p>
            ) : null}
            <button className="button button-primary" type="submit" disabled={downloading}>
              {downloading ? "Preparing certificate…" : "Download certificate"}
            </button>
          </form>
        </div>

        <aside className="certificate-preview" aria-label="Certificate preview">
          <div className="certificate-preview__topline">
            <span>IQ Arc</span>
            <span>Certificate</span>
          </div>
          <p className="certificate-preview__label">This certifies that</p>
          <p className="certificate-preview__name">{previewName || "Your name"}</p>
          <p className="certificate-preview__copy">
            completed the {result.total}-question reasoning test with an estimated IQ of{" "}
            <strong>{result.estimatedIq}</strong>.
          </p>
          <div className="certificate-preview__score">
            <span>Accuracy</span>
            <strong>
              {result.score} / 100 · {result.correctCount} of {result.total}
            </strong>
          </div>
        </aside>
      </div>

      <footer className="result-footer">
        <p>
          This is an educational estimate, not a clinical IQ assessment. Timing, familiarity, and
          effort can affect online results.
        </p>
        {onRestart ? (
          <button className="button button-quiet" type="button" onClick={onRestart}>
            Retake the test
          </button>
        ) : null}
      </footer>
    </section>
  );
}
