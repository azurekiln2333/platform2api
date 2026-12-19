# Unified platform management and Compose deployment

## Goal

Provide one platform2api management panel for CNB, CodeBuddy, and ZCode, with a shared Compose deployment that uses each service's independently published image.

## Confirmed Background

- The user requested a handoff from `D:/My2KProjects/cnb2api-panel` to this workspace. `HANDOFF.md` records the source discussion as of 2026-11-09.
- On 2026-11-09, the user answered the task-creation question with "继续" and repeated that instruction. This authorizes task creation and planning. No final implementation plan has been reviewed or approved.
- CNB source: `D:/My2KProjects/cnb2api-panel`.
- CodeBuddy source: `D:/My2KProjects/codebuddy2api-main/codebuddy2api`.
- ZCode source: `D:/My2KProjects/zcode2api/ZCode2api`.
- This repository currently contains Trellis scaffolding and the handoff, with no commits or product implementation. Existing uncommitted files belong to the user or other sessions.
- The existing `00-bootstrap-guidelines` task is separate from this product task.

## Requirements

- R1: The platform2api workspace owns the combined management panel for the three services.
- R2: CNB, CodeBuddy, and ZCode retain independent source repositories and container images.
- R3: A shared Compose configuration deploys the selected service images together with platform2api.
- R4: Preserve existing uncommitted files and other sessions' edits in all four repositories.
- R5: Treat suggestions in `HANDOFF.md` as proposals until the corresponding product decisions are confirmed.
- R6: Run the three services independently on three local ports. The unified platform2api panel connects to their management interfaces. The user explicitly confirmed this arrangement on 2026-11-09: "统一管理统一部署" and "三家三个本地端口，再由统一面板接管".
- R7: The first version provides unified management and deployment. Existing service-specific model-call addresses and keys remain separate; merging them is outside this task's scope.
- R8: The first version takes over all existing management functions from all three services, including provider-specific functions. The user explicitly selected "三家现有功能全部接管" instead of a common-functions-only version. A link to an original panel is not sufficient coverage of a required function.

- R9 (2026-11-09 user): UI, layout, styling and interaction align with `D:/My2KProjects/cnb2api-panel` (Vue console in `web/`). Reuse its components/styles rather than redesign.
- R10: Home overview shows quota for CNB, CodeBuddy and ZCode as three separate sections/cards. Never sum or blend them.
- R11: Account management is one unified list covering all three systems; each account carries a system tag (cnb/codebuddy/zcode) with filter. Account authorization/login flows of all three systems work from this page.
- R12: API conventions (routes, auth, error shape, pagination) align with cnb2api-panel; panel API is extended to cover all three systems under a per-system namespace.
- R13: Panel login mirrors cnb2api-panel exactly: admin key OR OIDC SSO, opaque session cookie; no multi-role. Commits are conventional-commit style with NO AI/co-author attribution, in every repo touched.

## Acceptance Criteria

- [ ] AC1 (R1, R8): All existing management workflows in the three source services are available within platform2api, including provider-specific actions. Verify coverage against a source-backed feature inventory.
- [ ] AC2 (R2): Each service remains independently buildable and publishable from its own repository.
- [ ] AC3 (R3): The documented Compose deployment pulls and starts the agreed image combination and preserves each service's required persistent data.
- [ ] AC4 (R4): Changes stay within the approved task scope and preserve unrelated edits.
- [ ] AC5 (R5): The final reviewed plan explicitly identifies the accepted behavior and deferred features.
- [ ] AC6 (R6): One local Compose deployment starts the unified panel and three independent services; each service has a distinct local endpoint that the panel can manage.
- [ ] AC7 (R7): Model requests continue to use the corresponding service's existing endpoint and authentication, without requiring platform2api to forward model requests.
- [ ] AC8 (R8): Each inventoried workflow has an implementation destination and verification evidence; no existing feature is silently omitted or replaced solely with a link to the original panel.

## Out of Scope

- A common model-call address, common inference key, or cross-service model routing.
- Managing remote hosts is not part of the confirmed local deployment target.
- Merging the three service repositories, moving their account schedulers into platform2api, or combining their persistent data stores.

## Current Planning Boundary

The current work covers source inspection, an interface and authentication inventory, and requirements clarification. It does not authorize product implementation, service execution against live accounts, commits, publishing, or deployment.

## Blocking Product Decisions

None. Panel login resolved by R13 default. Service-to-service auth resolved in design.md (small token patch per service repo).

## Source Evidence

- [Integration overview](research/integration-overview.md): comparison, deployment constraints, and the confirmed local management topology.
- [CNB inventory](research/cnb-management.md): management endpoints, session-only guard, separate data/log mounts, and independently deployed workers.
- [CodeBuddy inventory](research/codebuddy-management.md): OIDC/CSRF management boundary, revision-aware changes, and persistent SQLite directory.
- [ZCode inventory](research/zcode-management.md): panel cookie, mixed console/legacy routes, and current Compose defaults.

These are static source findings. No published-image combination or live-service compatibility has been verified. A supported shared management credential has not been established.

## Remaining Technical Questions

- How should authenticated service-to-service management work while preserving each service's browser-login behavior?
- Which integration changes, if any, need to live in the independent service repositories?
- Which implementation stack, API compatibility contract, and image-update policy fit the confirmed scope?
- What field-level normalization and test fixtures are required for the operations selected for the first version?
- Complete the source-backed workflow inventory, including service-specific automation, media, backup, update, and authentication/settings interactions. "All existing functions" is the approved scope; detailed coverage is source research, not another scope-reduction question.

## Artifact Status

This is an initial PRD with a completed first static integration inventory, not a converged plan. Research is saved under `research/`. The technical design, execution plan, and curated context manifests will be completed after the blocking decisions are resolved. Task status remains `planning`.
