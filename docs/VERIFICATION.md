# Verification Log

Environment: Windows, Node.js v24.21.0, npm 11.19.0. Final validation was run after the IRT difficulty scoring change, the IQ confidence range UI and email copy, the branded HTML email, the SMTP credential-check command, and the final production build.

## Final Results

| Check                     | Command                                        | Result                                                                                       |
| ------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Formatting                | `npm run format:check`                         | PASS — "All matched files use Prettier code style!"                                          |
| Lint                      | `npm run lint`                                 | PASS — 0 errors, 0 warnings (`--max-warnings 0`)                                             |
| Type check                | `npm run typecheck`                            | PASS — client, server, and scripts projects                                                  |
| Unit/integration tests    | `npm run test:coverage`                        | PASS — 16 files, **143/143 tests**, 0 skipped                                                |
| Coverage                  | (same run, V8)                                 | PASS — **97.39% statements, 93.82% branches, 100% functions, 97.32% lines** (thresholds 80%) |
| Production build          | `npm run build`                                | PASS — client (`dist/client`) and server (`dist/server`) built                               |
| End-to-end tests          | `npm run test:e2e`                             | PASS — **6/6** Playwright tests across Chromium and Mobile Chrome                            |
| Visual QA                 | `node scripts/visual-check.mjs`                | PASS — "Visual QA checks passed." on 375×812, 768×1024, 1440×900                             |
| SMTP check (unconfigured) | `npm run email:check`                          | EXPECTED FAILURE — exits 1 with "SMTP is not configured. Set SMTP_USER and SMTP_PASS..."     |
| Dependency audit          | `npm audit` and `npm audit --omit=dev`         | PASS — 0 vulnerabilities                                                                     |
| HTTP headers smoke check  | `Invoke-WebRequest` against production on 8790 | PASS — 200 OK with Helmet CSP, `X-Frame-Options: SAMEORIGIN`, `nosniff`, no `X-Powered-By`   |
| Server shutdown           | Port check after QA                            | PASS — ports 5173, 8787, and 8790 are not listening                                          |

## Coverage Detail

`npm run test:coverage` excludes: `**/*.test.{ts,tsx}`, `src/client/main.tsx`, `src/client/test-setup.ts`, `src/server/index.ts`, `src/server/data/**`, `src/shared/types.ts`.

| Area      | Statements       | Branches         | Functions      | Lines            |
| --------- | ---------------- | ---------------- | -------------- | ---------------- |
| All files | 97.39% (523/537) | 93.82% (304/324) | 100% (128/128) | 97.32% (510/524) |
| Client    | 94.21% (179/190) | 92.62% (138/149) | 100% (48/48)   | 94.09% (175/186) |
| Server    | 99.14% (344/347) | 94.86% (166/175) | 100% (80/80)   | 99.11% (335/338) |

Figures are from the final `npm run test:coverage` run. Server tests cover validation, IRT scoring and confidence-range edges, HTML/text email composition and escaping, SMTP configuration and verification mapping, email failure classification, rate-limit behavior, repositories, and static serving. The scoring suite was written test-first against the new IRT expectations and verified failing before `scoring.ts` was replaced.

## End-to-End Tests

`tests/e2e/quiz-flow.spec.ts` runs against the production build with `QUESTION_SET=e2e`, `MAIL_TRANSPORT=memory`, and an isolated SQLite database. It verifies:

1. A visitor completes the free test and sees an instant result without email.
2. A retryable email failure is shown while the score stays visible and the form remains retryable.
3. A successful optional email delivery reports success.

Both Chromium (desktop) and Mobile Chrome run all three tests.

## Visual QA

`scripts/visual-check.mjs` starts from an already-running production server:

```powershell
$env:NODE_ENV="production"; $env:PORT="8790"; $env:MAIL_TRANSPORT="memory"; $env:DATABASE_PATH="data/visual-attempts.sqlite"
node dist/server/server/index.js
# in another terminal
node scripts/visual-check.mjs
```

The script checks three viewports — mobile 375×812, tablet 768×1024, and desktop 1440×900 — and writes screenshots to `docs/screenshots/`.

Per-viewport checks:

- No horizontal overflow (`scrollWidth <= clientWidth`).
- No clipped elements extending beyond the viewport.
- No `backdrop-filter` usage on any element.
- Page containers (`.hero`, `.proof-strip`, `.method-section`, `.site-footer`) match the `.site-header` edges within 1.5 px; quiz and result shells are centered on the header axis.
- Tab traversal reaches the brand link and the primary CTA with a visible outline, and Enter opens the quiz.
- The quiz can be completed with the keyboard and the result view renders with no console or page errors.
- The result DOM exposes the estimated IQ and a formatted 95% confidence range; the final run observed `79` with `95% range 60–98` and four domain rows at every viewport.
- Under `prefers-reduced-motion: reduce`, transitions and animations complete within the numeric tolerance.

Final run result: `Visual QA checks passed.` across all three viewports with zero overflow, zero clipped elements, zero backdrop elements, no misaligned containers, and no console errors. The production server was stopped immediately after the run and port 8790 confirmed closed.

## Email Verification Notes

- **Unit-verified:** plain-text and branded HTML composition, HTML escaping of dynamic values (including display name, attempt ID, and timestamp), empty domain breakdown handling, bare sender address when display name is blank, `smtpConfigFromEnv` defaults and parsing, `createNodemailerMailer` HTML pass-through, and `verifySmtpConnection` configuration/auth/temporary error mapping with mocked transport and `verify()`.
- **Command-verified (unconfigured):** `npm run email:check` with no `SMTP_PASS` exits with code 1 and prints a safe configuration message without opening a network connection.
- **Not verified:** a real Gmail SMTP login or live delivery because no App Password was available in this environment.

## Security Review Notes

- `src/server/http/app.ts`: Helmet enabled globally, `x-powered-by` disabled, JSON body capped at 32 KB, strict Zod schemas, unknown question IDs rejected, duplicate attempts idempotent, rate limits on every API route, fixed error messages, and no stack traces or raw error text sent to clients.
- `src/server/domain/scoring.ts`: question `difficulty` values stay server-side and are never projected by `toPublicQuestion`; IRT calculation is deterministic over a fixed grid and clamps all reported outputs.
- `src/server/services/email-service.ts`: every dynamic value interpolated into the HTML email part is escaped; SMTP errors are classified into fixed codes; recipient hashes use SHA-256 over the trimmed lowercase address so plaintext addresses are not persisted in delivery keys.
- `src/server/services/nodemailer-mailer.ts`: credentials come only from configuration; missing credentials produce a non-retryable configuration error before any connection; transport timeouts are bounded; `verifySmtpConnection` uses `verify()` only.
- `scripts/email-check.ts`: prints only the configured user/host/port and fixed diagnostics; never prints `SMTP_PASS`.
- `src/server/index.ts`: server binds to `127.0.0.1`, production static serving is gated on `NODE_ENV=production`, and shutdown closes the database.
- `src/server/middleware/rate-limit.ts`: in-memory map bounded to 10,000 keys; expired keys pruned at capacity before oldest-key eviction; invalid capacities rejected.
- `.env.example` contains no real secrets; `.env`, `.env.*` (except `.env.example`), and `data/` are in `.gitignore`.
- Live header check on the production server returned `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, and related Helmet headers.

## Outstanding Gaps

### 1. Live Gmail delivery not verified

`SMTP_PASS` was not available during development. As a result:

- **Verified:** the free test and instant result, IQ confidence range in UI and both email parts, email form validation and states, HTML escaping, recipient hashing and deduplication, SMTP configuration fallback, auth/temporary error mapping, the memory-transport success path, the intercepted retryable failure path in E2E and unit tests, and the unconfigured `email:check` failure path.
- **Not verified:** actual SMTP authentication and delivery of a message through Gmail to a real mailbox from `jaorawalamufaddal7@gmail.com`.

To complete this check: set `SMTP_PASS` to a Gmail App Password in `.env`, run `npm run email:check`, then `npm run build && npm run start`, complete the test, request the email, and confirm receipt in the target inbox and in the Gmail "Sent" folder.

### 2. Git state

The workspace is not a Git repository (`Is directory a git repo: no`). No commits, branches, or remotes exist. Initialize a repository and commit when version control is desired; `.gitignore` is already prepared.

### 3. Multi-instance deployment

SQLite and the in-memory rate-limit store are single-process designs. Multi-replica hosting would need a shared database and shared rate-limit store (or gateway limits). The server also binds to loopback and expects a TLS reverse proxy for public traffic.

### 4. Psychometric calibration

Question difficulties are expert-set logits, and the prior is a generic standard normal distribution. The estimates and confidence ranges are educational illustrations on a short online test, not clinically normed scores.
