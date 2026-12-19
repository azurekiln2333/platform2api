# Design

## Verified starting point (2026-11-10)

| | key login | SSO | SSO config source | service-to-service |
|---|---|---|---|---|
| platform2api | `PLATFORM_ADMIN_KEY` | yes | console (`data/panel/panel.json`), env bootstrap optional | n/a |
| cnb2api-panel 1.2.13 | `PANEL_ADMIN_KEY` | yes | console (`data/panel.json`, secret encrypted), env bootstrap optional | `PLATFORM_TOKEN` bearer |
| codebuddy2api 1.5.8 | **none in console** (`web/src/App.tsx` only links to `/sso/login`) | yes | **env only**, fail-closed at startup (`app/sso_config.py`) | `PLATFORM_TOKEN` bearer |
| zcode2api 1.1.18 | `PANEL_KEY` | **none** (`/api/auth/config` hardcodes `sso.enabled:false`) | – | `PLATFORM_TOKEN` bearer |

Other facts: CNB refuses to start without `GATEWAY_KEY`. ZCode's upstream origin and model already default in code. CNB, CodeBuddy and platform2api images carry a `HEALTHCHECK`; ZCode's does not. The unified compose has a watchtower scope label but no watchtower service. All four images are public on `ghcr.io/azurekiln2333/*`.

## D1 One panel key

One variable name everywhere: **`PANEL_ADMIN_KEY`** (>= 12 characters).

- It is the console login key of that service.
- It is also the bearer credential for that service's management API.
- Legacy names remain accepted as aliases, new name wins: platform2api `PLATFORM_ADMIN_KEY`, zcode2api `PANEL_KEY`. cnb2api-panel already uses the name. codebuddy2api gains it.
- In the unified deployment all four containers receive the same value from `.env`.

## D2 Auth contract (reference: cnb2api-panel `src/app.mjs`, `src/auth.mjs`, `src/store.mjs`, `web/src/components/SsoSettings.vue`)

Each service keeps its own route prefix; semantics and payloads match.

1. **Public auth config** – `{ keyLoginEnabled, sso: { enabled, providerName, loginUrl } }`. The login page renders a key field when `keyLoginEnabled`, an SSO button when `sso.enabled`.
2. **Key login** – `POST { key }`, constant-time compare with `PANEL_ADMIN_KEY`, failure throttling, session cookie. `403` when key login is disabled.
3. **SSO login** – OIDC authorization code + PKCE + state + nonce. Admission by allow-list: `allowedSubjects`, or `allowedEmails` when the provider marks the email verified. Redirect URI derives from the public URL when set, otherwise from the request.
4. **SSO settings** – authenticated `GET`/`PATCH` with `ssoEnabled, keyLoginEnabled, issuer, clientId, clientSecret, scope, providerName, allowedSubjects, allowedEmails`. Persisted in the service's data directory. The client secret is never returned. Changes apply without a restart.
5. **Guards** – key login and SSO cannot both be off. Turning key login off requires the current session to have come from SSO with the same configuration. Enabling SSO or changing issuer/client runs discovery first.
6. **Env** – no OIDC variable is required. Variables a service already reads may seed an unconfigured store once; saved settings win afterwards.
7. **Management bearer** – `Authorization: Bearer <PANEL_ADMIN_KEY>` authorizes management routes without cookie, CSRF or origin checks. Constant-time compare. Never applies to model/data-plane routes. It stays valid when key login is disabled, because it is the service-to-service path. The existing `PLATFORM_TOKEN` branch keeps working where it exists but is removed from docs and examples.

## D3 Per service

**cnb2api-panel** – extend the bearer branch to accept `PANEL_ADMIN_KEY`. Make `GATEWAY_KEY` optional: when unset, generate one on first start and persist it in the data directory; the env value still wins; the console already reveals it. Trim `.env.example`.

**codebuddy2api** – add `PANEL_ADMIN_KEY`: console key login (login page, backend session) and management bearer. Move SSO to console-managed persisted settings per D2, applied without restart; the OIDC env variables become an optional one-time seed and a missing SSO configuration no longer blocks startup. Admission switches from the `role=admin`/`isAdmin` userinfo rule to the D2 allow-list. Add the SSO settings section to the console. Update the tests that assert "no password input".

**zcode2api** – accept `PANEL_ADMIN_KEY` (alias `PANEL_KEY`). Add SSO per D2: port `src/oidc.mjs` and `src/sso.mjs` from platform2api (dependency-free), persist under `ZCGW_DATA_DIR`, add the settings UI and login button. Add `PANEL_PUBLIC_URL`. Accept the panel key as management bearer. Add a `HEALTHCHECK` to the Dockerfile. Drop `GATEWAY_KEY`, `ZCODE_UPSTREAM_ORIGIN`, `ZCODE_MODEL` from the shipped compose (code defaults stay).

**platform2api** – read `PANEL_ADMIN_KEY` (alias `PLATFORM_ADMIN_KEY`). Each service credential defaults to the panel's own key; optional overrides `CNB_ADMIN_KEY`, `CODEBUDDY_ADMIN_KEY`, `ZCODE_ADMIN_KEY` cover deployments with distinct keys; the old `*_PLATFORM_TOKEN` names are still read as a last fallback. Update console wording that mentions `PLATFORM_TOKEN`.

## D4 `.env.example`

```
# Required, at least 12 characters. Logs into all four consoles; the panel also
# uses it to manage the three services.
PANEL_ADMIN_KEY=

# Only for a console served on its own domain: the origin browsers use.
PLATFORM_PUBLIC_URL=
CNB_PUBLIC_URL=
CODEBUDDY_PUBLIC_URL=
ZCODE_PUBLIC_URL=
```

Optional knobs live in the README only: `BIND_HOST` (default `127.0.0.1`), `WATCHTOWER_POLL_INTERVAL` (default `600`), `TZ` (any variable in `.env` reaches every container through `env_file`).

## D5 `docker-compose.yaml`

- A shared `x-` anchor carries `restart`, `init`, `env_file: .env`, watchtower labels and logging.
- `environment:` holds only what `.env` cannot express: the three Compose-DNS service URLs for the panel, and one public-URL mapping per service (`PANEL_PUBLIC_URL: ${CNB_PUBLIC_URL:-}`, `PUBLIC_ORIGIN: ${CODEBUDDY_PUBLIC_URL:-}`, `PANEL_PUBLIC_URL: ${ZCODE_PUBLIC_URL:-}`).
- Container host/port/data paths and health checks come from the images.
- Fixed host ports 9000 / 9002 / 8787 / 12283, bound to `${BIND_HOST:-127.0.0.1}`. No port variables: `env_file` would leak a host-port override into the container's listen port.
- Images default to `ghcr.io/azurekiln2333/<name>:latest` for all four, including CNB (the `docker.cnb.cool` mirror is behind GitHub).
- `watchtower` service copied from cnb2api-panel (`nickfedor/watchtower:1.23.2`, label-enable, scope, cleanup).
- Volumes stay one sub-directory per service under `./data`; the container paths differ, so they cannot share one anchor.

## D6 Release

Service repositories first (the unified compose pulls their `:latest`), then platform2api. Versions: cnb2api-panel 1.3.0, codebuddy2api 1.6.0, zcode2api 1.2.0, platform2api 0.2.0. platform2api's workflow gains a GitHub release step and a `docker compose config` check.

## Trade-offs

- One shared key means a leaked key opens all four consoles. Accepted for a single-operator deployment; distinct keys remain possible through the override variables.
- The management bearer survives "key login disabled". Whoever holds the key keeps API access until the key is rotated.
- CodeBuddy's SSO admission rule changes. Existing SSO deployments must add their subject or email to the allow-list after upgrading; the env seed keeps the provider settings.
