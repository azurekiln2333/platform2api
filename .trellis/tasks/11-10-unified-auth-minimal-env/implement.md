# Implementation plan

Read `prd.md` and `design.md` first. Four owners work in parallel; nobody edits another owner's repository.

## Owners

| Owner | Repository | Working tree | Branch |
|---|---|---|---|
| pi-cnb | cnb2api-panel | `D:\My2KProjects\_wt\cnb2api-panel` | `unified-auth` from `main` |
| pi-codebuddy | codebuddy2api | `D:\My2KProjects\_wt\codebuddy2api` | `unified-auth` from `main` |
| pi-zcode | zcode2api | `D:\My2KProjects\_wt\zcode2api` | `unified-auth` from `main` |
| pi-panel | platform2api | `D:\My2KProjects\platform2api` | `master` |

Service owners start with `git switch -c unified-auth main` inside their working tree. The `main` checkouts elsewhere on disk are not touched.

## Rules for every owner

- Follow the repository's own `AGENTS.md`, code style and test conventions.
- Commit only files you changed for this task, in small conventional commits (`feat(auth): …`, `refactor(deploy): …`, `docs: …`). No AI attribution lines.
- **Do not push, tag or merge.** The coordinator reviews, then pushes and releases.
- Finish with a release commit in the repository's existing style that bumps the version (see D6).
- Run the repository's full test suite and build before reporting. Report: commits, commands run with results, anything not done and why.
- If the design cannot be met as written, stop and report the conflict instead of improvising a different contract.

## pi-cnb

1. Bearer branch accepts `PANEL_ADMIN_KEY`; `PLATFORM_TOKEN` keeps working.
2. `GATEWAY_KEY` optional: generated and persisted on first start when unset; env wins.
3. `.env.example`, compose and README reflect it; `PLATFORM_TOKEN` leaves the examples.
4. Tests for 1 and 2. Release commit 1.3.0.

## pi-codebuddy

1. `PANEL_ADMIN_KEY`: backend key login session + management bearer.
2. SSO settings persisted and console-managed (D2 items 3–6), hot-applied; env becomes a one-time seed; startup no longer fails without SSO configuration.
3. Console: login page with key field and SSO button driven by the public auth config; SSO settings section.
4. Update unit, e2e and docs that assume SSO-only login. Release commit 1.6.0.

## pi-zcode

1. `PANEL_ADMIN_KEY` with `PANEL_KEY` alias; management bearer accepts it.
2. SSO per D2: port the OIDC modules from platform2api, persistence, routes, settings UI, login button; `PANEL_PUBLIC_URL`.
3. Dockerfile `HEALTHCHECK`; compose and docs drop `GATEWAY_KEY`, `ZCODE_UPSTREAM_ORIGIN`, `ZCODE_MODEL`.
4. Tests. Release commit 1.2.0.

## pi-panel

1. `src/server.mjs`: `PANEL_ADMIN_KEY` with alias; per-service credential defaults and overrides (D3).
2. Console and adapter wording no longer mentions `PLATFORM_TOKEN`.
3. `.env.example` per D4; `docker-compose.yaml` per D5; `docker-compose.build.yaml` kept in sync; README rewritten for the new setup.
4. Workflow: `docker compose config` check in the test job; GitHub release step on tags (model it on cnb2api-panel's workflow).
5. Tests updated. Release commit 0.2.0.

## Validation

- cnb2api-panel, zcode2api, platform2api: `node --test` suites plus the web build and web tests.
- codebuddy2api: the Python suite and the web unit/e2e suites the repository documents.
- platform2api: `docker compose config` runs in CI (no Docker on the workstation).

## Review gates

1. Coordinator reads each diff against D2 before anything is pushed.
2. Services are pushed, tagged and their CI confirmed green before platform2api is tagged.

## Rollback

Each service change sits on its own branch until review. After release, the previous image tags (1.2.13, 1.5.8, 1.1.18, v0.1.0) remain pullable; pin them in compose to roll back.
