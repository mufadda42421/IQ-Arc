# Verification Log

Environment: Windows, Node.js v24.21.0, npm 11.19.0. Final validation was run after removing the email feature and adding the client-rendered, name-personalized certificate.

## Final Results

| Check                    | Command                                             | Result                                                                                         |
| ------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Formatting               | `npm run format:check`                              | PASS — "All matched files use Prettier code style!"                                            |
| Lint                     | `npm run lint`                                      | PASS — 0 errors, 0 warnings (`--max-warnings 0`)                                               |
| Type check               | `npm run typecheck`                                 | PASS — client, server, and Vercel API projects                                                 |
| Unit/integration tests   | `npm run test:coverage`                             | PASS — 15 files, **108/108 tests**, 0 skipped                                                  |
| Coverage                 | (same run, V8)                                      | PASS — **98.21% statements, 93.52% branches, 99.06% functions, 98.16% lines** (thresholds 80%) |
| Production build         | `npm run build`                                     | PASS — client (`dist/client`) and server (`dist/server`) built                                 |
| End-to-end tests         | `npm run test:e2e`                                  | PASS — **8/8** Playwright tests across Chromium and Mobile Chrome                              |
| Visual QA                | `node scripts/visual-check.mjs`                     | PASS — "Visual QA checks passed." on 375×812, 768×1024, 1440×900                               |
| Dependency audit         | `npm audit` and `npm audit --omit=dev`              | PASS — 0 vulnerabilities                                                                       |
| HTTP headers smoke check | `Invoke-WebRequest` against production on 8790      | PASS — 200 OK with Helmet CSP, `X-Frame-Options: SAMEORIGIN`, `nosniff`, no `X-Powered-By`     |
| Production Vercel smoke  | HTTP probes against `https://iq-arc-two.vercel.app` | PASS — APIs, SPA deep links, and JSON error envelopes verified live (see below)                |
| Server shutdown          | Port check after QA                                 | PASS — ports 5173, 8787, and 8790 are not listening                                            |

## Coverage Detail

`npm run test:coverage` excludes: `**/*.test.{ts,tsx}`, `src/client/main.tsx`, `src/client/test-setup.ts`, `src/server/index.ts`, `src/server/data/**`, `src/shared/types.ts`.

| Area      | Statements       | Branches         | Functions        | Lines            |
| --------- | ---------------- | ---------------- | ---------------- | ---------------- |
| All files | 98.21% (549/559) | 93.52% (231/247) | 99.06% (106/107) | 98.16% (535/545) |
| Client    | 97.93% (331/338) | 93.63% (147/157) | 98.33% (59/60)   | 97.89% (325/332) |
| Server    | 98.64% (218/221) | 93.33% (84/90)   | 100% (47/47)     | 98.59% (210/213) |

Figures are computed from the final `coverage/coverage-summary.json`. Server tests cover request validation, IRT scoring and confidence-range edges, rate-limit behavior, repositories (memory and SQLite), static serving without exposing answer keys or difficulties, and the Vercel serverless app's health/questions/attempts routes, deterministic replay, validation errors, and unknown-route handling. Client tests cover the landing/test/result state flow, session restore, question visuals, certificate name validation and filename sanitization, Canvas 2D drawing (including name fit-to-width and bundled-font loading), PNG rendering failures, and the download trigger via a stubbed browser URL/anchor layer. The scoring suite was written test-first against the IRT expectations and verified failing before `scoring.ts` was replaced.

## End-to-End Tests

`tests/e2e/quiz-flow.spec.ts` runs against the production build with `QUESTION_SET=e2e` and an isolated SQLite database. It verifies:

1. A visitor completes the free test and sees an instant result (`50 / 100`, `1 of 2 correct`).
2. The result offers a certificate name input, download button, "Your name" preview, and **no** `input[type="email"]` controls.
3. Submitting a blank name shows the validation alert and does not start a download.
4. Filling "Ada Lovelace" updates the live preview, downloads a file named `IQ-Arc-Certificate-Ada-Lovelace.png`, shows the downloaded status message, and keeps the score visible.

Both Chromium (desktop) and Mobile Chrome run all four tests.

## Vercel Production Verification

Verified live at `https://iq-arc-two.vercel.app/` after pushing commit `18df8ee` (auto-deployed from `master`):

| Probe                                 | Expected                               | Observed                                                                                       |
| ------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /api/health`                     | 200 JSON                               | `200 application/json` — `{"success":true,"data":{"status":"ok","questionSetId":"iq-arc-v1"}}` |
| `GET /api/questions`                  | 200 JSON, 24 public questions, no keys | `200 application/json` — 24 questions; fields `id,domain,prompt,options` only                  |
| `POST /api/attempts` (valid)          | 201 JSON result                        | `201 application/json` — score, correct count, IQ estimate/range, percentile, domains          |
| `POST /api/attempts` (same payload)   | 200 and identical result               | `200 application/json` — byte-for-byte identical result JSON                                   |
| `POST /api/attempts` (empty answers)  | 400 `VALIDATION_ERROR`                 | `400 application/json` — `VALIDATION_ERROR`                                                    |
| `POST /api/attempts` (stale set)      | 409 `QUESTION_SET_CONFLICT`            | `409 application/json` — `QUESTION_SET_CONFLICT`                                               |
| `POST /api/attempts` (malformed JSON) | 400 `INVALID_JSON`                     | `400 application/json` — `INVALID_JSON`                                                        |
| `GET /api/not-a-route`                | 404 JSON `NOT_FOUND`                   | `404 application/json` — `{"success":false,"error":{"code":"NOT_FOUND",...}}`                  |
| `GET /`                               | 200 SPA HTML                           | `200 text/html` — root element and hashed Vite asset script present                            |
| `GET /results/demo-deep-link`         | 200 SPA HTML, same document as `/`     | `200 text/html` — identical body to `/`                                                        |

The first Vercel deployment of the API functions returned `500 FUNCTION_INVOCATION_FAILED` because the server sources used explicit `.ts` relative import extensions that the Vercel Node function builder left unresolved at runtime. Switching server and `api/` relative imports to `.js` extensions (and removing `allowImportingTsExtensions` / `rewriteRelativeImportExtensions` from `tsconfig.server.json`) resolved the failure; adding `api/[...path].ts` provides the JSON `NOT_FOUND` envelope for unmapped API paths.

## Visual QA

`scripts/visual-check.mjs` starts from an already-running production server:

```powershell
$env:NODE_ENV="production"; $env:PORT="8790"; $env:DATABASE_PATH="data/visual-attempts.sqlite"
node dist/server/server/index.js
# in another terminal
node scripts/visual-check.mjs
```

The script checks three viewports — mobile 375×812, tablet 768×1024, and desktop 1440×900 — and writes screenshots to `docs/screenshots/`, including `certificate-{mobile,tablet,desktop}.png`.

Per-viewport checks:

- No horizontal overflow (`scrollWidth <= clientWidth`).
- No clipped elements extending beyond the viewport.
- No `backdrop-filter` usage on any element.
- Page containers (`.hero`, `.proof-strip`, `.method-section`, `.site-footer`) match the `.site-header` edges within 1.5 px; quiz and result shells are centered on the header axis.
- Tab traversal reaches the brand link and the primary CTA with a visible outline, and Enter opens the quiz.
- The quiz can be completed with the keyboard and the result view renders with no console or page errors.
- The result DOM exposes the estimated IQ, a formatted 95% confidence range, and four domain rows. On the final run the mobile screenshot showed a completed fixture with estimated IQ `79`, `95% range 60–98`, and four domain rows; exact score values vary with the answers given by the checker.
- The result DOM exposes the certificate name input, download button, "Your name" preview, and zero email inputs; filling "Ada Lovelace" updates the preview name without horizontal overflow.
- Under `prefers-reduced-motion: reduce`, transitions and animations complete within the numeric tolerance.

Final run result: `Visual QA checks passed.` across all three viewports with zero overflow, zero clipped elements, zero backdrop elements, no misaligned containers, and no console errors. The production server was stopped immediately after the run and port 8790 confirmed closed.

## Certificate Verification Notes

- **Unit-verified:** name normalization (trim/collapse whitespace), blank/control-character/over-48-character rejection, acceptance of 48-character names, filename sanitization and `Candidate` fallback, date formatting and invalid-date fallback, Canvas drawing calls and drawn text (title, name, IQ, accuracy, percentile, range, date, attempt prefix), shrink-to-fit for a 48-character name, font-loading tolerance, rejection of invalid names before canvas creation, rejection when the browser lacks 2D canvas or blob output, object URL creation/revocation, anchor download filename, and propagation of render failures.
- **E2E-verified:** the real production build in Chromium and Mobile Chrome downloads an actual PNG named after the entered test-taker name, blank names are blocked, the live preview updates, and no email input exists.
- **Not verified:** pixel-level visual regression of the downloaded PNG file across browsers (asserted through Canvas call assertions and the on-page preview screenshots in `docs/screenshots/`). The certificate is an educational keepsake, not a verified credential.

## Security Review Notes

- `src/server/http/app.ts`: Helmet enabled globally, `x-powered-by` disabled, JSON body capped at 32 KB, strict Zod schemas, unknown question IDs rejected, duplicate attempts idempotent, rate limits on every API route, fixed error messages, and no stack traces or raw error text sent to clients.
- `src/server/domain/scoring.ts`: question `difficulty` values stay server-side and are never projected by `toPublicQuestion`; IRT calculation is deterministic over a fixed grid and clamps all reported outputs.
- `src/server/http/contracts.ts`: attempt payloads use `.strict()` objects; attempt IDs must be UUIDs, option indexes are bounded integers, duplicate question IDs are rejected, and answer arrays are capped to the set size.
- `src/client/features/results/certificate.ts`: names are validated for printable characters, control characters are rejected, filenames strip illegal path characters (`<>:"/\|?*`), and no name or certificate data is transmitted or persisted server-side.
- `src/server/repositories/*`: SQLite writes use parameterized statements; the database file stays outside the client bundle and is git-ignored.
- `src/server/vercel-app.ts` and `api/*.ts`: the Vercel functions reuse the hardened Express app with an in-memory attempt repository and `trustProxyHops: 1`; `vercel.json` excludes `/api/*` from the SPA rewrite and avoids SQLite on the serverless filesystem.
- `src/server/index.ts`: server binds to `127.0.0.1`, production static serving is gated on `NODE_ENV=production`, and shutdown closes the database.
- `src/server/middleware/rate-limit.ts`: in-memory map bounded to 10,000 keys; expired keys pruned at capacity before oldest-key eviction; invalid capacities rejected.
- `.env.example` contains no real secrets; `.env`, `.env.*` (except `.env.example`), and `data/` are in `.gitignore`.
- Live header check on the production server returned `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and related Helmet headers.

## Outstanding Gaps

### 1. Multi-instance deployment

SQLite and the in-memory rate-limit store are single-process designs. Multi-replica hosting would need a shared database and shared rate-limit store (or gateway limits). The server also binds to loopback and expects a TLS reverse proxy for public traffic. On Vercel, serverless instances use the in-memory attempt repository (attempts are not persisted across cold starts) and the in-memory rate-limiter is per-instance.

### 2. Vercel serverless behavior

Production endpoints, error envelopes, and SPA deep links were verified live on `https://iq-arc-two.vercel.app/` (see [Vercel Production Verification](#vercel-production-verification)). Remaining serverless constraints: attempts and rate-limit counters are per instance and reset on cold starts; deeper unmapped paths such as `/api/health/extra` return Vercel's plain-text platform 404 rather than the JSON envelope; and `/api` without a trailing slash matches the SPA rewrite. Re-run the production probes after future Vercel or `@vercel/node` builder changes.

### 3. Psychometric calibration

Question difficulties are expert-set logits, and the prior is a generic standard normal distribution. The estimates and confidence ranges are educational illustrations on a short online test, not clinically normed scores.

### 4. Certificate verification

The downloaded certificate is an unverified, self-downloaded keepsake rendered in the browser. It is not a credential that a third party can validate, and its rendering depends on browser Canvas 2D support.
