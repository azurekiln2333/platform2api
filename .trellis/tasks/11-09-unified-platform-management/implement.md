# Implementation plan (4 parallel pi workers; supervisor reviews)

Rule for all: stay inside your owned paths; never touch cnb2api-panel dir content except read; commit nothing (supervisor commits); report in <=10 lines when done; append gaps to `research/coverage-matrix.md` rows you own.

## Contract first (P1 finishes in step 0 before others code against it)
P1 writes `src/adapters/README.md` + stub adapters with the interface in design.md within the first pass.

## P1 – Core backend + Compose  (owns: `src/**` except `src/adapters/{cnb,zcode,codebuddy}.mjs`, `docker-compose*.yaml`, `Dockerfile`, `.env.example`, `README.md`, `test/core*`)
Server, login/session, adapter registry, `/api/p/*` proxy, `/api/overview`, `/api/accounts` aggregation, tag store, `/api/accounts/auth/*` routing, Compose with 4 services + data dirs, health checks, tests.

## P2 – Frontend shell  (owns: `web/**` except `web/src/views/{cnb,zcode,codebuddy}/**`)
Copy cnb2api-panel web shell; login, layout, sidebar, Overview (3 separate quota cards), unified Accounts page (system badge, tag filter/edit, authorize dialogs for all 3), Settings; router slots for per-system pages. Playwright smoke.

## P3 – CNB + ZCode  (owns: `src/adapters/{cnb,zcode}.mjs`, `web/src/views/{cnb,zcode}/**`, `test/adapter-{cnb,zcode}*`)
Adapters + every remaining management page of CNB and ZCode (keys, settings, logs, usage, workers, updater, media, backup... per inventory). Fill coverage-matrix rows.

## P4 – CodeBuddy + service patches  (owns: `src/adapters/codebuddy.mjs`, `web/src/views/codebuddy/**`, `test/adapter-codebuddy*`, plus the `PLATFORM_TOKEN` patch in each of the 3 service repos on branch `platform-token`)
Token bearer patch in cnb2api-panel/codebuddy2api/ZCode2api repos (minimal, env-gated, with test), CodeBuddy adapter + pages (OIDC-free via token, revision-aware settings), then build `research/coverage-matrix.md` skeleton from the 3 inventories (do this FIRST, 15 min, others depend on it).

## Order
P4 matrix skeleton + P1 contract -> P1/P2/P3/P4 in parallel -> integration pass (supervisor) -> `trellis-check` -> compose up smoke with mock/stub services.

## Validation
`npm test`, `npm --prefix web run build`, `docker compose config`, Playwright smoke on overview/accounts. No live accounts, no publishing.
