# Research: Cross-service integration overview

- Query: What is already reusable, and which decisions block the first platform2api plan?
- Scope: Synthesis of the three local source inventories in this directory and `HANDOFF.md`.
- Date: 2026-11-09.

## Confirmed Direction

platform2api owns the combined management panel. CNB, CodeBuddy, and ZCode keep their independent repositories and images. Compose provides shared deployment. The user has authorized this planning task, not a final implementation plan.

The user subsequently confirmed three local service ports managed by the common panel. This task covers unified management and deployment; combining model-call addresses, client keys, or model routing is out of scope. Remote-host administration is not required by the confirmed local topology.

## Evidence Summary

| Concern | CNB | CodeBuddy | ZCode |
| --- | --- | --- | --- |
| Management routes | `/api/*` | `/admin/*`, `/sso/*` | `/api/*` plus root legacy routes |
| Normal panel authentication | Admin-key or OIDC login, opaque session cookie | OIDC session by default in Compose, with CSRF/origin checks | Optional panel-key login, signed session cookie |
| Shared service credential | Not established | Not established in normal SSO deployment | Not established |
| Configured container port | 9002 | 8787 | 12283 in current Compose; 8787 plain-source default |
| Persistence mount targets | `/app/data` and `/app/logs` | `/data/auth` | `/app/data` |
| Current image updater | Enabled by default | Optional profile | Enabled by default |

Source anchors and limitations are in `cnb-management.md`, `codebuddy-management.md`, and `zcode-management.md`.

## Planning Consequences

1. Existing APIs make an adapter-based panel plausible, but unattended service authentication is not a solved shared contract. Browser login and service-to-service access are separate decisions.
2. Similar-looking APIs are not interchangeable: account IDs/actions, key management, settings revisions, log pagination, and response shapes differ. Capability-aware adapters are a design candidate.
3. A common deployment must give each service a distinct host data location. Do not reuse both services' `./data` bindings literally in one directory, or share CodeBuddy's SQLite directory between running instances.
4. Default image tags in source are not a verified compatible release set. Pinning or publishing a tested combination and choosing updater behavior remain design work.
5. CodeBuddy needs OIDC configuration in its normal Compose mode. A four-application Compose file alone does not resolve external identity-provider setup.
6. The CNB workspace worker remains an independently deployed component. Adding the CNB panel container does not provision or update those workers.
7. The user subsequently selected complete coverage of existing management functions. The representative API inventory must therefore be expanded into a workflow coverage matrix before final planning review.

## Confirmed Topology and Remaining Decisions

One platform2api panel connects to three independently running local services. Compose launches the panel and service images together. The three existing model-call endpoints remain available independently.

The user selected "三家现有功能全部接管". Common pages and provider-specific automation and operational functions all belong in the first version; original-panel links alone cannot satisfy this requirement. Platform login remains a pending product decision. Detailed workflow coverage is now source research, not a question about reducing scope.

Selecting internal Compose service addresses, adapter request formats, and private service authentication are technical design work. Do not ask the user to design Docker networking or interpret session/CSRF internals.

## Research Limitations

The three dispatched research agents stopped because of HTTP 429 rate limits before writing artifacts. The main session completed the source inspection and wrote these notes. No service was run, no upstream was contacted, no live credentials were read, and no source repository was modified. Request-level compatibility and published-image validation remain future work after scope approval.
