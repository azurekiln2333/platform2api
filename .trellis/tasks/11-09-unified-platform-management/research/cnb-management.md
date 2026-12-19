# Research: CNB management integration

- Query: Which existing CNB management interfaces and deployment contracts can platform2api reuse?
- Scope: Internal, static inspection of `D:/My2KProjects/cnb2api-panel`.
- Date: 2026-11-09.
- Verification boundary: Working-tree source and repository documentation only. No service, production data, credentials, or published image was accessed.

## Findings

All source anchors below are relative to the source repository above.

### Management authentication

- The server requires distinct administrator and gateway keys, each at least 12 characters (`src/app.mjs:111`).
- `POST /api/session` accepts `{ key }` and creates an opaque `cnb_session` cookie. It returns 403 when key login is disabled (`src/app.mjs:501`).
- Sessions live in a process-local map and expire; a restart loses them (`src/app.mjs:152`, `src/app.mjs:167`). The cookie is HttpOnly and SameSite=Strict (`src/app.mjs:181`).
- Public authentication metadata and OIDC login/callback routes precede the session guard. Subsequent management routes require `getSession(req)` (`src/app.mjs:486`, `src/app.mjs:543`). There is no management Bearer-token branch in this guard.
- Mutating `/api/` requests validate Origin when supplied. Missing Origin is accepted by the helper (`src/app.mjs:183`, `src/app.mjs:483`). This is different from CodeBuddy's explicit CSRF-token contract.
- OIDC settings and the allowed administrator identities remain service-owned (`.trellis/spec/backend/oidc-authentication.md:1`).

### Representative management surfaces

| Area | Existing interface | Evidence / shape |
| --- | --- | --- |
| Overview | `GET /api/overview` | `src/app.mjs:615`; includes accounts, settings, hourly data, credit rates and stats |
| Accounts | `GET/POST /api/accounts`; `GET/PATCH/DELETE /api/accounts/:id` | `src/app.mjs:704`, `src/app.mjs:718`; list returns `{ accounts }`, item returns `{ account }` |
| Account actions | `POST /api/accounts/:id/{probe,inference-probe,quota,wake,registration,pat,credentials}` | `src/app.mjs:719`, `src/app.mjs:744`; some operations trigger upstream work or reveal credentials |
| Models | `GET /api/models` | `src/app.mjs:706`; `{ models }` |
| Usage | `GET /api/credits/rates`, `GET /api/usage/history`, `GET/POST /api/usage/comparison` | `src/app.mjs:683`, `src/app.mjs:690`, `src/app.mjs:698` |
| Settings | `GET/PATCH /api/settings` | `src/app.mjs:769`; `{ settings }` |
| Logs | `GET /api/logs`, `/api/logs/{requests,audit,system}`, `/api/logs/requests/:id` | `src/app.mjs:780`, `src/app.mjs:788`; optional offset pagination and export |
| Inference access | `GET /api/access`, `POST /api/access/key` | `src/app.mjs:812`; masked gateway key or explicitly revealed key, not a general multi-key CRUD API |

Inference-key verification is a separate branch (`src/app.mjs:434`). Its existence does not authorize or implement a unified inference gateway in platform2api.

### Deployment contract

- Compose source: `docker-compose.yaml`.
- Image default: `docker.cnb.cool/azurekiln/cnb2api-panel:latest` (`docker-compose.yaml:3`). This is the configured tag, not a registry-verified release.
- Container listener: `9002`; host mapping defaults to loopback `9002` (`docker-compose.yaml:11`, `docker-compose.yaml:15`).
- Separate mounts: `./data:/app/data` and `./logs:/app/logs` (`docker-compose.yaml:17`). Preserve the full data directory including encryption material; do not read or edit it from the unified panel.
- The template loads an existing `.env`. It starts a scoped Watchtower instance by default (`docker-compose.yaml:28`).
- The CNB workspace worker is a separate deployment artifact; updating the panel image does not update already-running workers (`.trellis/spec/backend/deployment.md`, "Worker usage deployment").

## Integration Implications — Proposals, Not Approved Requirements

1. A server-side adapter could use the supported key-login flow while key login remains enabled, but must handle session expiration and service restarts.
2. SSO-only installations require a deliberate integration contract. Do not silently enable key login, reuse browser cookies, or bypass the service guard.
3. Consider an explicit service-management credential in the source repository if unattended integration must work independently of browser login. This requires separate design and approval.
4. Preserve provider-specific actions and usage coverage rather than presenting all three services as identical CRUD stores.

## Related Specs

- `.trellis/spec/backend/oidc-authentication.md`
- `.trellis/spec/backend/deployment.md`
- `.trellis/spec/backend/model-inventory.md` and `.trellis/spec/backend/token-usage.md` are follow-up references for field-level normalization.

## Caveats / Not Found

- This is a representative integration inventory, not an exhaustive endpoint schema or a runtime compatibility test.
- Session handling, error mapping, sensitive-field filtering, and the exact first-version operation set still require design.
- No claim is made that the currently published image matches this working tree.
