# Reverse Engineering Notes

This project was built as an original implementation after observing the public workflow of `https://www.myiqtested.com/`. REA (Reverse Engineering Agent) was used for static analysis and the findings were paired with passive runtime observation. No reference source code, copy, question bank, images, or branding were copied into this repository.

## Method

- **Tooling:** The REA MCP server was unavailable in this environment, so the supported `rea-agents@6.7.0` CLI fallback was used. Results are stored under `.analysis/`.
- **Collection:** Public assets referenced by the landing page were fetched into `.analysis/myiqtested-app`, and the application-specific scripts were copied into `.analysis/rea-core` for focused analysis.
- **Static analysis:** `analyze_javascript_application` was run against both directories. Helper scripts in `.analysis/` (`crawl.mjs`, `summarize-rea.mjs`, `extract-rea-key.mjs`, `extract-rea-observations.mjs`) produced the focused report and observation extracts.
- **Runtime observation:** The public quiz flow was exercised passively to confirm what a visitor actually experiences: the test auto-advances after an answer is selected, an anonymous attempt is created on the server, and results are revealed without requiring an email address.

### Evidence IDs

| Artifact                         | Evidence ID                                                           |
| -------------------------------- | --------------------------------------------------------------------- |
| `.analysis/rea-core-report.json` | `ev_13365d9da53ee0233ce44f05a3e2301815e32518ad9e163faa0732df5da0937d` |
| `.analysis/rea-report.json`      | `ev_a47a0b03b4761eca6d865da5a508a5b17ecfdfdf44c6b913d95e31bb077d7d7b` |
| Subject digest (core)            | `099ac4fe5eb6a2c612dcc55671c3405ac3cb7b007d1dc777c73415aad3cbb7a8`    |
| Subject digest (full crawl)      | `acd02329866a5aa657aa5c83fefc24271ca5e5ca5d468df9c399260944b394c6`    |

### Core Report Statistics

Artifacts were parsed as inert text and never executed by REA.

| Metric                  | Core (`rea-core`)    | Full crawl (`myiqtested-app`) |
| ----------------------- | -------------------- | ----------------------------- |
| Relevant JS files       | 6                    | —                             |
| Text bytes read         | 72,874               | —                             |
| Parsed / skipped files  | 6 / 0                | —                             |
| Parse failures          | 0                    | —                             |
| Visited AST nodes       | 19,145               | —                             |
| Findings                | 394                  | —                             |
| Application graph       | 160 nodes, 406 edges | 1,633 nodes, 2,319 edges      |
| Semantic relation graph | 12,592 nodes         | 61,684 nodes                  |

The focused analysis extracted 250 structured observations: 209 JavaScript module facts, 29 storage accesses, 8 endpoint facts, and 4 JavaScript asset facts.

## What Was Observed

- **Test flow:** selecting an answer advances immediately to the next question; a session in progress is resumable in the browser.
- **Server-side attempt lifecycle:** static findings include calls to `/api/tests/${r}/start` and `/api/tests/${r}/score`, indicating an anonymous attempt is started and scored by the server rather than purely in the browser.
- **Storage use:** browser storage calls for local and session storage were observed, including literal keys `miq_classic_trial_plan` and `miq_sdl`, plus category-like identifiers `IQ_VERBAL`, `IQ_SPATIAL`, and `IQ_NUMERICAL`.
- **Free result access:** the reference reveals results without requiring email or payment.

### REA Limitations

REA's own report lists these limitations, which were respected when interpreting results:

- Static imports, endpoints, and storage relationships do not prove runtime execution.
- Graph coverage is incomplete; missing facts are not evidence of absence.
- Obfuscated or dynamic references remain unresolved.
- Bundle factories were recovered from AST literals and never invoked.
- JavaScript and HTML were parsed as inert text; bundle bootstrap code was not executed.

## How Findings Were Applied

| Observation                            | Decision in IQ Arc                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------- |
| Auto-advance on selection              | Implemented, with a Back control and keyboard support.                                        |
| Anonymous server-side attempt creation | Implemented as `POST /api/attempts` with a client-generated UUID; no account needed.          |
| Server-side scoring                    | Implemented in `src/server/domain/scoring.ts`; the public payload never includes answer keys. |
| Free, instant result reveal            | Implemented; the result dashboard renders immediately and email is strictly optional.         |
| Cross-domain categories                | Implemented as four domains with six original questions each.                                 |
| Browser restore during a session       | Implemented with `sessionStorage` under a new key (`iq-arc-session-v1`).                      |

## Deliberate Differences

- **Original content:** All 24 questions, prompts, options, explanations, and spatial visuals were authored for IQ Arc. No reference questions or answer data were extracted or reused.
- **Original identity:** The name, copy, typography, color palette, layout, and components are new. The design avoids glassmorphism entirely.
- **Different API shape:** IQ Arc uses `/api/questions` and `/api/attempts` with its own request/response contracts rather than mirroring the reference endpoints.
- **No tracking or advertising:** Only functional session persistence and optional hashed email deduplication are stored.
- **Explicit estimation framing:** Results are labeled as educational estimates, not clinical assessments.
- **No literal reference keys or identifiers** appear in the shipped source; the reference keys listed above exist only in the `.analysis` evidence.
