# Research: CodeBuddy management integration

- Query: Which existing CodeBuddy management interfaces and authentication contracts can platform2api reuse?
- Scope: Internal, static inspection of `D:/My2KProjects/codebuddy2api-main/codebuddy2api`.
- Date: 2026-11-09.
- Verification boundary: Working-tree source and repository documentation only. No service, production data, credentials, or published image was accessed.

## Findings

All source anchors below are relative to the source repository above.

### Management authentication

- The runtime installs native SSO when enabled, then passes that service to `install_admin` (`app/runtime_management.py:140`).
- The normal Compose configuration enables `CODEBUDDY2API_SSO_ENABLED=true` and requires public-origin/OIDC configuration (`docker-compose.yml:35`, `docs/deployment.md:34`). Missing SSO configuration is not an automatic fallback to API-key login.
- `install_admin` installs `SSOAdminMiddleware` in SSO mode, otherwise `AdminMiddleware` (`app/admin_api.py:265`).
- The SSO middleware authorizes `/admin/*` through a live SSO identity. Writes and `GET /admin/oauth/poll` additionally require CSRF validation (`app/sso_auth.py:523`). `POST /admin/session` is rejected in SSO mode (`app/sso_auth.py:548`).
- CSRF validation requires the trusted public origin and the session's `X-CSRF-Token` (`app/sso_auth.py:351`). `/sso/session` returns the browser session and CSRF token (`app/sso_auth.py:294`, `app/sso_auth.py:596`).
- The service documents live UserInfo authorization requiring the matching subject, `role=admin`, and `isAdmin=true`; inference-key headers do not authorize management in SSO mode (`docs/development.md:17`).
- A legacy `header_identity` helper exists, but returns no identity when an administrator account exists (`app/admin_auth.py:428`). The non-SSO middleware also requires initialized account mode (`app/admin_auth.py:576`). Its presence is not evidence of a supported unattended management-token path in the normal deployment.
- Disabling SSO changes the service's authentication mode and does not enable password login in its maintained React console (`docs/deployment.md:188`). Do not choose that behavior on the user's behalf.

### Representative management surfaces

| Area | Existing interface | Evidence / shape |
| --- | --- | --- |
| Overview and usage | `GET /admin/dashboard` | `app/admin_api.py:1274`; days 1/7/30/90, granularity auto/hour/day, health/storage/credits metadata; unavailable audit data returns 503 |
| Credentials | `GET /admin/credentials`, `PATCH/DELETE /admin/credentials/:id` | `app/admin_api.py:237`, `app/admin_api.py:253`, `app/admin_api.py:725`; list returns `{ credentials }` |
| Enrollment/import | `POST /admin/oauth/start`, `GET /admin/oauth/poll`, credential upload/refresh-import | `app/admin_api.py:183`, `app/admin_api.py:853`, `app/admin_api.py:915`; enrollment is separate from console login |
| Models | `GET /admin/models`; create/update/delete and scan/probe operations | `app/admin_api.py:591`; response includes `revision`, model policy and catalog status |
| Keys | `GET/POST /admin/keys`, item patch/delete, rotate/reveal | `app/admin_api.py:450`, `app/admin_api.py:493`; list returns `{ external, items }` |
| Settings | `GET/PATCH /admin/settings` | `app/admin_api.py:548`; PATCH accepts `values` plus `revision`; CLI/environment-locked fields cannot be changed |
| Logs | `GET /admin/logs`, `GET /admin/logs/:id` | `app/admin_api.py:956`; kinds request/runtime/admin/credit, cursor pagination, limit 1–200 |
| Other capabilities | Media, storage/backups, updates, performance and account automation | Routes in `app/admin_api.py`; existence alone does not put them in platform2api's first version |

Stale configuration revisions become HTTP 409 (`app/admin_api.py:281`). An adapter must not hide conflicts or treat an unavailable audit store as zero usage.

### Deployment contract

- Image default: `ghcr.io/azurekiln2333/codebuddy2api:latest` (`docker-compose.yml:23`). This is a local configuration value, not a verified registry release.
- Container listener: `8787`; loopback host mapping by default (`docker-compose.yml:28`).
- The whole authentication/data directory mounts at `/data/auth` (`docker-compose.yml:31`, `docker-compose.yml:58`). It contains credentials and SQLite state; concurrent instances must not share it (`docs/development.md:31`).
- Watchtower is optional under the `auto-update` profile (`docker-compose.yml`, Watchtower service).
- A downgrade across a control-schema change requires a compatible backup of the whole data directory while stopped, not only an older image (`docs/deployment.md:164`).

## Integration Implications — Proposals, Not Approved Requirements

1. Reuse the service's management API through an adapter while keeping persistence and account scheduling in CodeBuddy.
2. Resolve service-to-service authorization before promising one-login unattended management. The current SSO browser session is not automatically shared with platform2api.
3. Preserve per-service revisions, locked fields, log cursors, and unavailable-data states in the adapter contract.
4. If a dedicated management credential is added later, design it as a separate supported service contract. Do not convert an inference key into unrestricted administration as an incidental implementation detail.

## Related Specs / Documentation

- `AGENTS.md`: native SSO, persistence, settings precedence, and offline tests.
- `docs/development.md`: authentication boundaries and synthetic SSO fixtures.
- `docs/deployment.md`: Compose configuration, storage, and rollback.
- `.trellis/spec/backend/index.md`: currently template entries; it does not define an additional established integration contract.

## Caveats / Not Found

- No supported management service-token contract was established for the normal SSO deployment.
- Full request schemas and exact implementation-stack choices remain follow-up work after scope selection.
- No backend was imported or started, and no source-to-image equivalence was tested.
