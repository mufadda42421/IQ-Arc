# IQ Arc

A free, original, 24-question reasoning test with instant results and a downloadable certificate. Built as a clean-room implementation after reverse engineering the workflow of [myiqtested.com](https://www.myiqtested.com/) with REA. No reference code, copy, questions, or visual assets were reused.

- **Landing page:** editorial-technical layout with a sample result card, three feature pillars, and a clear free-test CTA; solid ink surfaces, lime/coral/blue accents, sharp borders, zero glass effects.
- **Test flow:** 24 questions (6 each across logical, verbal, numerical, and spatial reasoning), roughly 8 minutes, auto-advance on selection, keyboard accessible.
- **Results:** instant score, estimated IQ range, percentile, per-domain breakdown, and a downloadable certificate with the test-taker's name.
- **Free end to end:** the full test and results never require an email address, account, or payment.

> Results are educational estimates, not clinical assessments.

## Quick Start

Requires **Node.js 22 or newer** (the server uses the built-in `node:sqlite` module).

```bash
npm install
cp .env.example .env      # optional; only needed to customize port or database path
npm run dev               # API on http://127.0.0.1:8787, Vite UI on http://127.0.0.1:5173
```

For a production-style local run:

```bash
npm run build
npm run start             # serves API + built client at http://127.0.0.1:8787
```

## Environment Variables

All configuration is environment-only. `.env` is git-ignored; commit only `.env.example`.

| Variable           | Default                        | Purpose                                                                |
| ------------------ | ------------------------------ | ---------------------------------------------------------------------- |
| `PORT`             | `8787`                         | HTTP port. The server binds to `127.0.0.1`.                            |
| `NODE_ENV`         | `development`                  | Set to `production` to serve `dist/client` from the API server.        |
| `TRUST_PROXY_HOPS` | `0`                            | Number of trusted reverse-proxy hops. Keep `0` when exposed directly.  |
| `DATABASE_PATH`    | `data/attempts.sqlite`         | SQLite database path. Use `:memory:` for ephemeral runs.               |
| `QUESTION_SET`     | `iq-arc-v1`                    | Set to `e2e` for the deterministic two-question Playwright fixture.    |

No email or SMTP configuration is required. The certificate is generated entirely in the browser.

## Scripts

| Command                         | What it does                                                               |
| ------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                   | Runs the API (`tsx watch`) and Vite dev server together.                   |
| `npm run build`                 | Builds the client (`dist/client`) and compiles the server (`dist/server`). |
| `npm run start`                 | Runs the compiled server.                                                  |
| `npm run typecheck`             | Type-checks client and server TypeScript projects.                         |
| `npm run lint`                  | ESLint with zero warnings allowed.                                         |
| `npm run format`                | Prettier write.                                                            |
| `npm run format:check`          | Prettier check.                                                            |
| `npm test`                      | Vitest unit and integration suite.                                         |
| `npm run test:coverage`         | Vitest with V8 coverage and 80% global thresholds.                         |
| `npm run test:e2e`              | Playwright E2E on Chromium and Mobile Chrome.                              |
| `npm run check`                 | Typecheck + lint + tests.                                                  |
| `node scripts/visual-check.mjs` | Responsive/visual QA screenshots and layout checks (see docs).             |

## Architecture

```
src/
├── client/                 React 19 + Vite SPA
│   ├── App.tsx             Landing, test, and result state machine
│   ├── api.ts              Typed fetch client
│   ├── session.ts          sessionStorage quiz/result restore
│   ├── styles.css          Responsive editorial-technical design system
│   └── features/
│       ├── quiz/           Question flow and auto-advance
│       ├── results/        Score, percentile, domain breakdown, certificate download
│       └── questions/      Spatial rotation/matrix visuals
├── server/                 Express 5 + TypeScript API
│   ├── index.ts            Env config, SQLite setup, shutdown
│   ├── http/app.ts         Routes, validation, Helmet, rate limits, static serving
│   ├── http/contracts.ts   Zod request schemas
│   ├── domain/             Question-set mapping and server-side scoring
│   ├── data/               24-question bank (answer keys live server-side only)
│   ├── middleware/         Bounded in-memory rate limiter
│   └── repositories/       SQLite and in-memory attempt stores
├── shared/types.ts         Shared public API and result types
scripts/
└── visual-check.mjs        Responsive/visual Playwright QA
```

### Request Flow

1. `GET /api/questions` returns the public question set. Correct answers are stripped out.
2. The client generates a UUID `attemptId` and keeps progress in `sessionStorage` so a refresh does not lose answers.
3. `POST /api/attempts` validates the payload with Zod, scores it on the server, and persists it in SQLite. Repeating the same `attemptId` returns the stored result idempotently instead of creating a duplicate.
4. The client renders the result dashboard immediately. The test-taker can enter their name and download a high-resolution PNG certificate generated entirely in the browser — no server call or email needed.

### API

| Method | Path                             | Notes                                                                                                                                  |
| ------ | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/health`                    | Liveness plus active question-set id.                                                                                                  |
| `GET`  | `/api/questions`                 | Public question set; never includes `correctOption`.                                                                                   |
| `POST` | `/api/attempts`                  | Idempotent scoring. `201` on create, `200` on replay, `400` invalid body, `409` stale question set.                                    |
| `POST` | `/api/attempts/:attemptId/email` | `202` on send or deduplicated replay; `404` unknown attempt; `502` retryable SMTP failure; `503` email not configured or auth failure. |

Responses use a consistent envelope: `{ "success": true, "data": ... }` or `{ "success": false, "error": { "code", "message", "retryable" } }`.

### Scoring

All scoring happens in `src/server/domain/scoring.ts` and uses an item-response-theory (IRT) style estimator calibrated with a per-question `difficulty` logit that stays server-side:

- **3PL-style likelihood:** `P(correct | θ, b) = c + (1 - c) / (1 + exp(-(θ - b)))`, with fixed unit discrimination and four-option guessing `c = 0.25`.
- **Prior and posterior:** a standard normal prior `N(0, 1)` is combined with the item likelihood over a fixed grid `θ ∈ [-5, 5]` at step `0.05`. Posterior mean and standard deviation are computed from normalized weights, so results are deterministic.
- **Reported values:**
  - `score = round(correctCount / total * 100)`
  - `estimatedIq = clamp(round(100 + 15 * posteriorMean), 55, 145)`
  - `iqRange = { low, high }` from `100 + 15 * (posteriorMean ± 1.96 * posteriorSD)`, rounded and clamped to 55–145
  - `iqStandardError = round(15 * posteriorSD * 10) / 10`
  - `percentile = clamp(round(normalCdf(posteriorMean) * 100), 1, 99)`
- **Domain breakdowns** report correct/total/percentage per reasoning domain.

The estimated IQ and 95% confidence range are transparent educational estimates derived from a short online test, not clinical or psychometric norms. Short tests and inconsistent response patterns widen the range automatically.

### Data and Session Storage

- **SQLite** (`data/attempts.sqlite` by default, WAL mode): `attempts` stores each attempt's result JSON; `email_deliveries` stores `(attempt_id, recipient_key, sent_at)` for per-recipient deduplication.
- **Browser `sessionStorage`**: key `iq-arc-session-v1` restores an in-progress quiz or last result for the current tab only.

### Rate Limiting

- `/api/*`: 60 requests/minute per IP.
- `POST /api/attempts`: 30 requests/minute per IP.
- `POST /api/attempts/:id/email`: 5 requests/hour per IP, 3 requests/hour per recipient hash, and 100 requests/day across the process.
- The in-memory store is bounded to 10,000 keys, pruning expired entries before evicting the oldest key. For multi-instance deployments, replace it with a shared store or enforce limits at the gateway.

## Testing and QA

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run test:e2e
```

Current evidence (last full run):

- **Vitest:** 16 files, 143 tests passing; coverage 97.39% statements, 93.82% branches, 100% functions, 97.32% lines. Exclusions: `src/client/main.tsx`, `src/client/test-setup.ts`, `src/server/index.ts`, `src/server/data/**`, `src/shared/types.ts`, and test files.
- **Playwright:** 6 tests passing across Chromium and Mobile Chrome (free flow, retryable email failure without hiding the score, successful optional email delivery).
- **Visual QA:** `scripts/visual-check.mjs` passed on 375×812, 768×1024, and 1440×900 with zero horizontal overflow, zero clipped elements, zero `backdrop-filter` usage, aligned page containers, visible keyboard focus, no console errors, and reduced-motion compliance. Screenshots are in `docs/screenshots/`.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities; `npm audit` reports 0 vulnerabilities.

See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the full verification log and gaps, and [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md) for the REA findings that informed the build.

## Security Notes

- Helmet sets a strict Content-Security-Policy, HSTS, `X-Content-Type-Options: nosniff`, frame denial, referrer policy, and cross-origin policies. `X-Powered-By` is disabled.
- JSON request bodies are capped at 32 KB; malformed JSON returns `400` and oversized payloads return `413`.
- Zod schemas are strict: unknown fields are rejected, option indexes are bounded, duplicate question IDs are rejected, and email recipients reject header-control characters.
- Answer keys, SMTP credentials, and SQLite files never reach the client.
- Email failures return fixed, generic messages. Raw SMTP or stack details are only written to server logs.
- Secrets exist only in environment variables; `.env`, `.env.*` (except `.env.example`), and `data/` are git-ignored.
- The server binds to `127.0.0.1`; put it behind a TLS-terminating reverse proxy for public deployment and set `TRUST_PROXY_HOPS` to match only the proxies you control.

## Known Limitations

- **Live Gmail delivery is unverified.** No `SMTP_PASS` was configured in this environment, so real delivery to a mailbox has not been observed and `npm run email:check` was only verified in its unconfigured state (it exits non-zero with a clear message). The email UI, success path (memory transport), retryable failure path, HTML/text composition and escaping, and mailer unit tests are verified. Add a Gmail App Password, run `npm run email:check`, and retry the optional email on a real result to confirm live delivery.
- **Rate limiting is process-local.** It is suitable for a single-instance deployment; use a shared store for horizontal scaling.
- **SQLite is single-node storage.** Fine for a single server; move to a network database before running multiple replicas.
- **Not a Git repository.** The workspace has no `.git` directory, so there is no commit history or remote state.
- **Informational estimate only.** The IQ, confidence range, and percentile figures are derived from performance on a short online test for education and entertainment, not clinical or psychometric norms. Question difficulties are expert-calibrated, not normed on a population sample.

## Documentation

- [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md) — REA method, observed reference workflow, and what was deliberately not copied.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — deeper design decisions, data model, and error handling.
- [docs/VERIFICATION.md](docs/VERIFICATION.md) — commands run, results, security review notes, and outstanding gaps.
