# Design: platform2api unified panel

## Stack
Mirror cnb2api-panel: Node (>=26) ESM server `src/`, Vue3+Vite console `web/`. Start by copying cnb2api-panel `web/` shell (styles.css, components, api.ts, auth.ts) and server `auth.mjs/app.mjs/server.mjs` patterns. Do NOT modify cnb2api-panel itself.

## Topology
Compose: `platform2api` (panel, :9000) + `cnb` (:9002) + `codebuddy` (:8787) + `zcode` (:12283), each its own published image, own host data dir (`./data/{panel,cnb,codebuddy,zcode}`), no shared SQLite. Panel reaches services by Compose DNS (`http://cnb:9002` etc., configurable via env `CNB_URL/CODEBUDDY_URL/ZCODE_URL`). Host ports also published so model endpoints stay independent.

## Service auth (panel -> service)
Browsers never talk to services. Panel server proxies. Each service repo gets a minimal patch: env `PLATFORM_TOKEN`; requests with `Authorization: Bearer <PLATFORM_TOKEN>` (constant-time compare) bypass session/OIDC/CSRF on management routes. Unset = disabled (backward compatible). Panel env holds the three tokens. Patches live in the service repos on their own branch `platform-token`, one small commit each, no unrelated edits.

## Panel API (aligned with cnb2api-panel conventions)
- `POST /api/login|logout`, `GET /api/session` (single admin key, cookie session, as cnb2api-panel).
- `/api/p/{cnb|codebuddy|zcode}/*` : adapter passthrough/normalizing proxy to each service's existing management routes (full feature coverage; pages may use native shapes).
- `GET /api/overview` : `{ cnb:{quota,health,...}, codebuddy:{...}, zcode:{...} }` – per-system, never merged; one failing system returns `{error}` for that key only.
- `GET /api/accounts?system=&tag=` unified list: `{id:"<system>:<nativeId>", system, label, status, quota, tags[]}`; panel-owned tag store (`data/panel/tags.json`) for user tags; system tag automatic.
- Account authorization: `POST /api/accounts/auth/{system}/start|poll|complete` wrapping each system's existing login/OAuth/token-import flow.
Adapter interface (src/adapters/<sys>.mjs): `health, overview, listAccounts, accountAction, startAuth, pollAuth, call(path,opts)`.

## Frontend
Copy cnb2api-panel layout. Sidebar: Overview, Accounts (unified, system badge + filter), then one section per system holding that system's remaining pages (ported from its own panel/console, pixel-aligned with cnb2api-panel styling), Settings. Overview = 3 quota cards side by side, each with its own units.

## Coverage
Feature inventory in `research/*-management.md` expanded into `research/coverage-matrix.md` (workflow -> panel page -> endpoint -> test). AC1/AC8 are checked against it.

## Risks
Unverified image compatibility; CodeBuddy OIDC when token absent (patch required); CNB workers remain separate. Rollback: panel is additive; service patches are env-gated.
