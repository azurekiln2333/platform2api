# Align four-panel auth and minimise env/compose

## Goal

The four consoles (platform2api, cnb2api-panel, codebuddy2api, zcode2api) authenticate the same way, the unified deployment needs almost nothing in `.env`, and images update themselves again.

## Requirements

- R1 Every console offers exactly two login methods: **panel key** and **SSO**. Behaviour and settings are the same in all four; cnb2api-panel is the reference.
- R2 SSO is configured **in each console** and persisted by that service. It is never required in `.env`.
- R3 Setting the panel key is enough to log in with it. A console without a key login (CodeBuddy today) gets one; a console without SSO (ZCode today) gets it.
- R4 The unified panel reaches each service **with that service's panel key**. `CNB_PLATFORM_TOKEN`, `CODEBUDDY_PLATFORM_TOKEN`, `ZCODE_PLATFORM_TOKEN` disappear from `.env` and compose.
- R5 Anything adjustable in a console, or with a sane built-in default, leaves `.env`/compose: gateway keys (`CNB_GATEWAY_KEY`, `ZCODE_GATEWAY_KEY`), `ZCODE_UPSTREAM_ORIGIN`, `ZCODE_MODEL`, every OIDC variable, `COMPOSE_PROJECT_NAME`, `TZ`, per-service bind hosts.
- R6 `.env` keeps only: the panel key, and one public URL per console for consoles served on their own domain.
- R7 `docker-compose.yaml` loads `.env` with `env_file` instead of re-declaring variables line by line, and relies on image defaults for container-internal settings.
- R8 Watchtower auto-update is back, configured like cnb2api-panel.
- R9 After checks pass: conventional commits, push to GitHub, CI builds images and publishes releases.

## Constraints

- Existing standalone deployments of each service keep working: old variable names stay accepted as aliases, nothing that was optional becomes required.
- Each service keeps its own repository, image and data directory.
- Model/inference endpoints are untouched.

## Acceptance Criteria

- [ ] AC1 `.env.example` contains `PANEL_ADMIN_KEY` and the four public-URL variables, nothing else that needs a value.
- [ ] AC2 `docker compose config` succeeds with only `PANEL_ADMIN_KEY` set (verified in CI).
- [ ] AC3 Each console: key login works when the key is set; SSO can be enabled, edited and disabled from the console without a restart or env change; the two cannot both be disabled.
- [ ] AC4 Each service authorizes `Authorization: Bearer <panel key>` on management routes; the unified panel manages all three with no token variables set.
- [ ] AC5 Compose contains a watchtower service and every application container carries the enable + scope labels.
- [ ] AC6 Each repository's own test suite passes; new behaviour has tests.
- [ ] AC7 Four releases published by CI with images on GHCR.
