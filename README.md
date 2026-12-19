# IQ Arc

A free, original, 24-question reasoning test with instant results and a downloadable certificate. Built as a clean-room implementation after reverse engineering the workflow of [myiqtested.com](https://www.myiqtested.com/) with REA. No reference code, copy, questions, or visual assets were reused.

- **Landing page:** editorial-technical layout with a sample result card, three feature pillars, and a clear free-test CTA; solid ink surfaces, lime/coral/blue accents, sharp borders, zero glass effects.
- **Test flow:** 24 questions (6 each across logical, verbal, numerical, and spatial reasoning), roughly 8 minutes, auto-advance on selection, keyboard accessible.
- **Results:** instant score, estimated IQ range, percentile, per-domain breakdown, and a downloadable certificate with the test-taker's name.
- **Free end to end:** the full test, results, and certificate never require an email address, account, or payment.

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

| Variable           | Default                | Purpose                                                               |
| ------------------ | ---------------------- | --------------------------------------------------------------------- |
| `PORT`             | `8787`                 | HTTP port. The server binds to `127.0.0.1`.                           |
| `NODE_ENV`         | `development`          | Set to `production` to serve `dist/client` from the API server.       |
| `TRUST_PROXY_HOPS` | `0`                    | Number of trusted reverse-proxy hops. Keep `0` when exposed directly. |
| `DATABASE_PATH`    | `data/attempts.sqlite` | SQLite database path. Use `:memory:` for ephemeral runs.              |
| `QUESTION_SET`     | `iq-arc-v1`            | Set to `e2e` for the deterministic two-question Playwright fixture.   |

No email, SMTP, or third-party API configuration is required. The certificate is generated entirely in the browser.

## Scripts

| Command                         | What it does                                                               |
| ------------------------------- | -------------------------------------------------------------------------- |
| `npm run dev`                   | Runs the API (`tsx watch`) and Vite dev server together.                   |
| `npm run build`                 | Builds the client (`dist/client`) and compiles the server (`dist/server`). |
| `npm run start`                 | Runs the compiled server.                                                  |
| `npm run typecheck`             | Type-checks client, server, and Vercel API TypeScript projects.            |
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
│       ├── results/        Score, percentile, domain breakdown, certificate renderer/download
│       └── questions/      Spatial rotation/matrix visuals
├── server/                 Express 5 + TypeScript API
│   ├── index.ts            Env config, SQLite setup, shutdown
│   ├── http/app.ts         Routes, validation, Helmet, rate limits, static serving
│   ├── http/contracts.ts   Zod request schemas
│   ├── domain/             Question-set mapping and server-side scoring
│   ├── data/               24-question bank (answer keys and difficulties live server-side only)
│   ├── middleware/         Bounded in-memory rate limiter
│   └── repositories/       SQLite and in-memory attempt stores
├── shared/types.ts         Shared public API and result types
scripts/
└── visual-check.mjs        Responsive/visual Playwright QA
```

### Request Flow

1. `GET /api/questions` returns the public question set. Correct answers and item difficulties are stripped out.
2. The client generates a UUID `attemptId` and keeps progress in `sessionStorage` so a refresh does not lose answers.
3. `POST /api/attempts` validates the payload with Zod, scores it on the server, and persists it in SQLite. Repeating the same `attemptId` returns the stored result idempotently instead of creating a duplicate.
4. The client renders the result dashboard immediately. The test-taker can enter a name and download a 1600×1131 PNG certificate generated entirely in the browser with Canvas 2D — no server call, account, or email needed.

### API

| Method | Path             | Notes                                                                                               |
| ------ | ---------------- | --------------------------------------------------------------------------------------------------- |
| `GET`  | `/api/health`    | Liveness plus active question-set id.                                                               |
| `GET`  | `/api/questions` | Public question set; never includes `correctOption` or `difficulty`.                                |
| `POST` | `/api/attempts`  | Idempotent scoring. `201` on create, `200` on replay, `400` invalid body, `409` stale question set. |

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

### Certificate

The certificate is composed in `src/client/features/results/certificate.ts`:

- **Input handling:** names are trimmed and collapsed to single spaces, must be 1–48 printable characters with no control characters, and are validated again at download time.
- **Rendering:** Canvas 2D draws a 1600×1131 px editorial design (ink frame, paper interior, lime/coral/blue accents, bundled Space Grotesk and Instrument Serif fonts) with the name, estimated IQ, 95% range, accuracy score, percentile, completion date, and short attempt ID. Long names shrink to fit the printable width.
- **Download:** the canvas becomes an `image/png` blob, is downloaded through a temporary object URL that is revoked afterwards, and is named `IQ-Arc-Certificate-<sanitized-name>.png` (falling back to `Candidate` if the sanitized name is empty).
- **Privacy:** nothing about the certificate leaves the page; no name, email, or image is sent to or stored by the server.

### Data and Session Storage

- **SQLite** (`data/attempts.sqlite` by default, WAL mode): `attempts` stores each attempt's result JSON keyed by `attempt_id` in local and single-server deployments.
- **Browser `sessionStorage`**: key `iq-arc-session-v1` restores an in-progress quiz or last result for the current tab only.

### Vercel Deployment

`vercel.json` builds the Vite client into `dist/client` and rewrites non-`/api` paths to `/index.html` so SPA deep links resolve. The API runs as Node functions in `api/` (`health.ts`, `questions.ts`, `attempts.ts`, plus the `[...path].ts` catch-all) built on the same Express app as the local server; server-side relative imports use explicit `.js` extensions so Node ESM and the Vercel function builder resolve the TypeScript sources correctly. Because serverless instances have an ephemeral filesystem, they use the in-memory attempt repository instead of SQLite. Scoring is deterministic and stays server-authoritative, so a retried attempt produces the same result from any instance; attempts are not persisted across cold starts. `/api/*` paths are excluded from the SPA fallback, and unmatched API routes handled by the catch-all function return the JSON `NOT_FOUND` envelope.

### Rate Limiting

- `/api/*`: 60 requests/minute per IP.
- `POST /api/attempts`: 30 requests/minute per IP.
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

- **Vitest:** 15 files, 108 tests passing; coverage 98.21% statements, 93.52% branches, 99.06% functions, 98.16% lines. Exclusions: `src/client/main.tsx`, `src/client/test-setup.ts`, `src/server/index.ts`, `src/server/data/**`, `src/shared/types.ts`, and test files.
- **Playwright:** 8 tests passing across Chromium and Mobile Chrome (free flow and instant result, certificate controls with no email inputs, blank-name rejection without download, named PNG certificate download).
- **Visual QA:** `scripts/visual-check.mjs` passed on 375×812, 768×1024, and 1440×900 with zero horizontal overflow, zero clipped elements, zero `backdrop-filter` usage, aligned page containers, visible keyboard focus, certificate preview name update, no email inputs, no console errors, and reduced-motion compliance. Screenshots are in `docs/screenshots/`.
- **Dependencies:** `npm audit --omit=dev` reports 0 vulnerabilities; `npm audit` reports 0 vulnerabilities.

See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the full verification log and gaps, and [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md) for the REA findings that informed the build.

## Security Notes

- Helmet sets a strict Content-Security-Policy, HSTS, `X-Content-Type-Options: nosniff`, frame denial, referrer policy, and cross-origin policies. `X-Powered-By` is disabled.
- JSON request bodies are capped at 32 KB; malformed JSON returns `400` and oversized payloads return `413`.
- Zod schemas are strict: unknown fields are rejected, option indexes are bounded, and duplicate question IDs are rejected.
- Answer keys, item difficulties, and SQLite files never reach the client.
- The certificate is rendered client-side on a same-origin canvas; the entered name is validated for printable characters and never transmitted.
- Secrets, if introduced for hosting, exist only in environment variables; `.env`, `.env.*` (except `.env.example`), and `data/` are git-ignored.
- The server binds to `127.0.0.1`; put it behind a TLS-terminating reverse proxy for public deployment and set `TRUST_PROXY_HOPS` to match only the proxies you control.

## Known Limitations

- **Rate limiting is process-local.** It is suitable for a single-instance deployment; use a shared store for horizontal scaling.
- **SQLite is single-node storage.** Fine for a single server; move to a network database before running multiple replicas.
- **Browser-generated certificate.** Download requires a browser with Canvas 2D `toBlob` support and blocks the download button with a clear error when the browser cannot render the image.
- **Informational estimate only.** The IQ, confidence range, and percentile figures are derived from performance on a short online test for education and entertainment, not clinical or psychometric norms. Question difficulties are expert-calibrated, not normed on a population sample.

## Documentation

- [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md) — REA method, observed reference workflow, and what was deliberately not copied.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — deeper design decisions, data model, and error handling.
- [docs/VERIFICATION.md](docs/VERIFICATION.md) — commands run, results, security review notes, and outstanding gaps.
