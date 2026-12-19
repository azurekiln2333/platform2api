# Research: ZCode management integration

- Query: Which existing ZCode management interfaces and deployment contracts can platform2api reuse?
- Scope: Internal, static inspection of `D:/My2KProjects/zcode2api/ZCode2api`.
- Date: 2026-11-09.
- Verification boundary: Working-tree source and repository documentation only. No service, production data, credentials, or published image was accessed.

## Findings

All source anchors below are relative to the source repository above.

### Management authentication

- `PANEL_KEY` enables panel authentication. The service checks the signed, expiring `zcgw_panel` cookie (`zcgw-server.mjs:33`, `zcgw-server.mjs:41`).
- `POST /api/session` and the legacy `/panel/session` alias accept `{ key }` and issue a seven-day HttpOnly, SameSite=Lax cookie (`zcgw-server.mjs:2608`, `zcgw-server.mjs:3064`).
- The management gate runs before console API and legacy management routes. When `PANEL_KEY` is set, the gate requires the panel cookie; inference-key verification is separate (`zcgw-server.mjs:3078`).
- When `PANEL_KEY` is absent, the panel is unauthenticated by design. The current Compose template comments out that environment entry (`docker-compose.yml:27`). This is existing behavior, not a selected default for platform2api.
- The inspected panel gate has no service-token branch and no CodeBuddy-style explicit CSRF-token check. Authentication metadata reports SSO disabled (`zcgw-server.mjs:3061`).

### Representative management surfaces

| Area | Existing interface | Evidence / shape |
| --- | --- | --- |
| Overview/accounts/usage | `GET /api/overview` | `zcgw-server.mjs:2684`, `zcgw-server.mjs:2853`; built from account, scheduler and usage state |
| Account edits | `PATCH /api/accounts/:id` | `zcgw-server.mjs:2974`; update returns `{ ok, account }`, not CNB's complete account payload |
| Account operations | Refresh, background self-test, claim/start and claim subroutes | `zcgw-server.mjs:2974`; some calls perform upstream work |
| Enrollment | `POST /api/onboard/start`, `GET /api/onboard/poll/:flowId`, `POST /api/onboard/redeem` | `zcgw-server.mjs:2843`; documented provider-aware asynchronous flow |
| Models | `GET /api/models` | `zcgw-server.mjs:2931`; returns `{ models }` with configured/discovered/eligible account information |
| Settings | `PATCH /api/settings`; legacy `GET/POST /pool/settings` | `zcgw-server.mjs:3048`, `zcgw-server.mjs:3120`; console write returns applied fields and resulting settings |
| Logs | `GET /api/logs`; legacy `GET /logs` | `zcgw-server.mjs:2857`, `zcgw-server.mjs:2899`, `zcgw-server.mjs:3183`; console list has offset pagination and export |
| Access metadata | `GET /api/access`, `POST /api/access/key` | `zcgw-server.mjs:2949`; refers to optional gateway master key |
| Managed keys | `GET/POST /keys`, `POST /keys/:id/{update,delete,reset}` | `zcgw-server.mjs:3170`; root paths, not `/api/keys` |
| Other legacy surfaces | `/stats`, `/quota`, `/pool`, `/security`, `/accounts/add`, `/accounts/update` | `zcgw-server.mjs:3120`, `zcgw-server.mjs:3169`, `zcgw-server.mjs:3181` |

The console resembles CNB's interface, but routes, response shapes, and supported operations differ. A shared URL prefix alone is not a complete adapter contract.

### Deployment contract

- Image default: `ghcr.io/azurekiln2333/zcode2api:latest` (`docker-compose.yml:16`). This is the configured tag, not a registry-verified release.
- Current Compose default: loopback host port and container listener `12283`, both controlled by `PORT` (`docker-compose.yml:20`, `docker-compose.yml:24`). Plain Node source defaults to `8787` (`zcgw-server.mjs:29`); preserve this distinction when adapting deployment.
- Data mount: `./data:/app/data` (`docker-compose.yml:37`).
- A `/health` container health check is already present (`docker-compose.yml:41`).
- Scoped Watchtower starts by default (`docker-compose.yml:56`).
- The source deployment spec makes an external browser/CDP service optional and forbids silently making a browser container mandatory (`.trellis/spec/backend/deployment.md:1`).

## Integration Implications — Proposals, Not Approved Requirements

1. A server-side adapter could use the supported panel-login flow and renew its cookie when required.
2. Establish an explicit authenticated management contract for the unified deployment; do not silently rely on the source template's unauthenticated panel mode.
3. Adapt root legacy endpoints where required, and keep provider-specific enrollment and long-running operation states visible.
4. Keep data ownership in the ZCode service instead of editing its JSON/JSONL files from platform2api.

## Related Specs

- `.trellis/spec/backend/console-onboarding.md`
- `.trellis/spec/backend/deployment.md`
- `.trellis/spec/backend/selftest.md` and `.trellis/spec/backend/coding-quota.md` are follow-up references if those operations enter scope.

## Caveats / Not Found

- Do not assume CNB and ZCode have identical CRUD APIs or interchangeable account IDs.
- The current Compose source and deployment prose differ on default-port wording; the explicit Compose expression above is the inspected deployment fact.
- This inventory is representative, not an exhaustive schema or runtime test. Published-image compatibility remains unverified.
