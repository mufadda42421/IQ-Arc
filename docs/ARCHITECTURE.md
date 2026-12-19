# Architecture

## Overview

IQ Arc is a single Node.js service with a static React client.

- **Client:** React 19, TypeScript, and Vite. No client-side router is needed; `App.tsx` manages the landing → test → result state machine and restores state from `sessionStorage`.
- **Server:** Express 5 with TypeScript, Zod validation, Helmet, and SQLite through the built-in `node:sqlite` module.
- **Shared:** `src/shared/types.ts` contains the API and result types used by both sides.

In production (`NODE_ENV=production`), the Express process serves both the API and the built client from `dist/client`. In development, Vite serves the UI on port 5173 and proxies `/api` to the API server on port 8787.

## Client Structure

```
src/client/
├── main.tsx                      React root and font imports
├── App.tsx                       Phase state, lazy session restore, API calls
├── api.ts                        Typed fetch wrappers and ApiError
├── session.ts                    Validated sessionStorage load/save/clear
├── styles.css                    Tokens, layout, components, responsive rules
└── features/
    ├── quiz/Quiz.tsx             Question rendering, answer selection, progress, Back
    ├── results/Result.tsx        Score orbit (IQ + 95% range), metric tiles, domain bars, certificate panel
    ├── results/certificate.ts    Name normalization/validation, Canvas 2D renderer, PNG download
    └── questions/QuestionVisual.tsx  Rotation and matrix visual renderers
```

### State Flow

1. **Landing:** explains the test, shows a sample result card and three feature pillars (free, private, fair), and introduces the four domains. The primary CTA starts the test.
2. **Loading:** fetches `GET /api/questions` with a retry path on failure.
3. **Quiz:** keeps a `Record<questionId, optionIndex>`. Selecting an option records the answer and auto-advances after a short beat; the last question submits. Progress persists to `sessionStorage` after each answer.
4. **Result:** receives the server-scored result, clears quiz progress, stores the result in `sessionStorage`, and renders the dashboard. The certificate panel validates a 1–48 character printable name, previews it live, and downloads a client-rendered PNG named `IQ-Arc-Certificate-<name>.png`; validation, browser-support, and render failures show a status message without hiding the score.

On reload, `App.tsx` lazily restores a stored quiz (if the active question set is still valid) or a stored result.

### Design System

The visual direction is editorial-technical: warm paper background, solid ink surfaces, lime/coral/blue accents, 1.5–2 px borders, hard offset shadows, Space Grotesk for UI text, and Instrument Serif for display headings. Fonts are bundled locally through `@fontsource` packages, so there is no runtime font CDN dependency.

Motion is short and functional; `prefers-reduced-motion` disables transitions and animations. Focus rings are visible on all interactive controls. There is no `backdrop-filter` usage anywhere.

## Server Structure

```
src/server/
├── index.ts                          Env parsing, DB path, listen/shutdown
├── http/
│   ├── app.ts                        Express app, middleware, routes, error handler
│   └── contracts.ts                  Zod schemas for attempt requests
├── domain/
│   ├── question-set.ts               QuestionSet type (with server-only difficulty) and public projection
│   └── scoring.ts                    IRT-style ability estimate, IQ range/SE, percentile, domain breakdown
├── data/
│   ├── question-bank.ts              Active 24-question set and E2E fixture set
│   └── questions/{logical,verbal,numerical,spatial}.ts  6 calibrated questions each
├── middleware/rate-limit.ts          Fixed-window limiter with bounded store
└── repositories/
    ├── attempt-repository.ts         Repository and record interfaces
    ├── sqlite-attempt-repository.ts  Persistent implementation
    └── in-memory-attempt-repository.ts  Test implementation
scripts/
└── visual-check.mjs                  Responsive/visual Playwright QA
```

### Middleware Order

1. `helmet()` security headers and disabled `X-Powered-By`.
2. `express.json({ limit: "32kb" })`.
3. General `/api` rate limit (60 requests/minute/IP).
4. Route-level rate limit on attempts.
5. API routes.
6. JSON 404 for unknown `/api/*` paths.
7. Static client files and HTML fallback when a client directory is configured.
8. Error handler mapping malformed JSON to 400, oversized bodies to 413, and everything else to a generic 500.

### Request Validation

`src/server/http/contracts.ts` defines strict Zod objects:

- `attemptId` must be a UUID.
- `questionSetId` must match the active set.
- `answers` is a non-empty array of `{ questionId, selectedOption }` with `selectedOption` an integer from 0 to 3, at most the number of questions, and no duplicate `questionId`.

Unknown fields are rejected by `.strict()`. Unknown question IDs are rejected during scoring. A mismatched question-set ID returns `409 QUESTION_SET_CONFLICT`.

### Scoring Model

Each question carries an expert-set difficulty `b` on a logit scale (`src/server/data/questions/*.ts`). Difficulty is server-only; `toPublicQuestion` never projects it to the browser.

```
P(correct | θ, b) = 0.25 + 0.75 / (1 + exp(-(θ - b)))   # 3PL with fixed unit discrimination, c = 0.25
log posterior(θ)  = -θ² / 2 + Σ log(P or 1 - P)          # N(0, 1) prior
grid              = θ ∈ [-5, 5] step 0.05 (201 points)
posterior mean μ  = Σ θ · w(θ) / Σ w(θ),  w(θ) = exp(log posterior(θ) - max)
posterior sd σ    = sqrt(Σ (θ - μ)² · w(θ) / Σ w(θ))
```

Reported values:

```
score            = round(correct / total * 100)
rawIq            = 100 + 15 * μ
estimatedIq      = clamp(round(rawIq), 55, 145)
iqRange.low      = clamp(round(rawIq - 1.96 * 15 * σ), 55, 145)
iqRange.high     = clamp(round(rawIq + 1.96 * 15 * σ), 55, 145)
iqStandardError  = round(15 * σ * 10) / 10
percentile       = clamp(round(normalCdf(μ) * 100), 1, 99)
```

Evaluating the posterior on a fixed grid keeps results deterministic and avoids optimizer tolerance differences. The standard normal prior and guessing floor stabilize short tests and extreme response patterns, and the confidence range widens when a test is short or responses are inconsistent. Domain tallies are computed from the same answer map.

This is a transparent mapping from a short online test to an educational estimate, not a clinically normed instrument; item difficulties are expert-calibrated rather than normed on a population sample.

### Persistence

```sql
CREATE TABLE IF NOT EXISTS attempts (
  attempt_id TEXT PRIMARY KEY,
  question_set_id TEXT NOT NULL,
  result_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

- WAL journal mode and a 5-second busy timeout are set on open.
- Attempt creation uses `createIfAbsent`, so retries with the same `attemptId` return the existing result with status 200 instead of double-scoring.
- `SqliteAttemptRepository` creates the parent directory when needed and exposes `close()` for graceful shutdown.

### Certificate Generation

- `Result.tsx` renders a certificate panel with a labeled name input, live preview card, status region, and download button. The input is limited to 48 characters and validated against blank, control-character, and oversized values.
- `certificate.ts` normalizes names (trim, collapse inner whitespace), builds a sanitized filename (`IQ-Arc-Certificate-<name>.png`, falling back to `Candidate` when nothing safe remains), and formats the completion date in UTC.
- `drawCertificate` paints a 1600×1131 px Canvas 2D design with the bundled Space Grotesk and Instrument Serif fonts, ink/paper surfaces, lime, coral, and blue accents, and the test-taker's name alongside the estimated IQ, 95% range, accuracy, percentile, date, and attempt prefix. Long names shrink until they fit the printable width.
- `renderCertificatePng` waits for the bundled fonts when available, rejects invalid names before touching the canvas, and rejects when the browser lacks 2D canvas or blob output.
- `downloadCertificate` creates a PNG blob, opens an object URL, clicks a temporary anchor with the `download` filename, and revokes the URL. No certificate data is sent to the server.

### Rate Limiting

`createRateLimit` uses a fixed-window counter keyed by scope and key (IP or another scope key). Failures return HTTP 429 with `Retry-After` and the standard error envelope. `InMemoryRateLimitStore` defaults to 10,000 keys, deletes expired keys at capacity before evicting the oldest key, and validates its capacity argument.

Because the store lives in process memory, limits reset on restart and are not shared between replicas. Production deployments with multiple instances should move these limits to a shared store or the reverse proxy.

### Configuration and Shutdown

`src/server/index.ts` loads `.env` via `dotenv`, reads configuration with safe integer fallbacks (`PORT`, `TRUST_PROXY_HOPS`, `DATABASE_PATH`, `QUESTION_SET`), serves `dist/client` only when `NODE_ENV=production`, and requires no mail or external-service credentials. `SIGINT` and `SIGTERM` close the HTTP server and then the database. The server always binds to `127.0.0.1`.

## Error Handling Summary

| Condition                    | Status | Code                    | Retryable |
| ---------------------------- | ------ | ----------------------- | --------- |
| Invalid request body/params  | 400    | `VALIDATION_ERROR`      | No        |
| Malformed JSON               | 400    | `INVALID_JSON`          | No        |
| Body over 32 KB              | 413    | `PAYLOAD_TOO_LARGE`     | No        |
| Unknown question / stale set | 409    | `QUESTION_SET_CONFLICT` | No        |
| Question set misconfigured   | 503    | `TEST_NOT_CONFIGURED`   | No        |
| Rate limit exceeded          | 429    | `RATE_LIMITED`          | Yes       |
| Unexpected server error      | 500    | `INTERNAL_ERROR`        | Yes       |

Client-side certificate failures (blank or invalid name, unsupported browser, canvas render failure) are handled in the result panel with accessible status or alert messages; they never trigger a server request.

Unexpected errors are logged server-side with only the error message; clients receive a generic message.
