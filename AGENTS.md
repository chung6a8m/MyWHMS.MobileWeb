# MyWHMS.MobileWeb agent instructions

Read [docs/INDEX.md](docs/INDEX.md), [Owner decisions](docs/decisions/OWNER_DECISIONS.md), the relevant roadmap/spec, API/session contract and acceptance cases before work. This is an independent React mobile web client of MyWHMS. Preserve the approved React + TypeScript + Vite + Ant Design Mobile + TanStack Router/Query stack, independent repo/build/deployment and Caddy same-origin topology. Do not replace the native MyWHMS MVC UI.

## Scope and truthfulness

- MW-00 was documentation only. MW-01A is OWNER_ACCEPTED / CLOSED for the frontend foundation and mock draft workflow; read [its closeout](docs/acceptance/MW-01A.md#closeout--2026-12-12) for exact evidence and limits. MW-BE-01 is OWNER_ACCEPTED / MERGED / MAIN CI VERIFIED for the backend companion only; see [its receipt](docs/acceptance/MW-BE-01.md). MW-01B is OWNER_ACCEPTED / CLOSED for live read integration and local Caddy dev with synthetic data; see [its closeout](docs/acceptance/MW-01B.md#closeout--2026-12-12) for tested SHAs, Main CI and limits. MW-01C is OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED for live Draft writes and in-tab recovery with synthetic Caddy dev data; see [its closeout](docs/acceptance/MW-01C.md#closeout--2026-12-12) for distinct real-integration and fixture regression SHAs and limits. MW-01D is OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED for Caddy static artifacts, stop/reopen and release/rollback on Windows loopback with synthetic data. Read [its closeout](docs/acceptance/MW-01D.md#closeout--2026-12-12) for original and requalification SHAs, F05-01/F05-02 and limits. MW-02 is OWNER_ACCEPTED / CLOSED / MAIN CI VERIFIED for Confirm/Cancel/Close, reservation and in-tab lifecycle recovery using synthetic data through Caddy dev HTTPS loopback/LocalDB. Read [its closeout](docs/acceptance/MW-02.md#closeout--2026-12-13) for original/requalification SHAs, F06-01/F06-02 and Main CI. Real devices, device CA trust, target host and production Sales authorization remain NOT_VERIFIED. MW-03 requires separately approved scope and acceptance; do not infer rollout authorization from sample closeout.
- Owner-approved decisions and engineering defaults are separate in the decision register. Implement routine details within that scope; escalate actual business-policy changes, not ordinary coding choices.
- Use one focused PR per increment. Do not auto-merge, deploy production, change DNS, or modify the backend repository without corresponding task authorization. A backend companion is a documented dependency, not permission to edit another repo.
- English code identifiers; Vietnamese primary UX with a vi/en localization seam. Frontend source uses UTF-8 without BOM and LF; future PowerShell files use the declared editor settings.

## Contracts and user data

- Revalidate the recorded backend SHA and API contract before live integration. Use the merged mobile-v1 bootstrap contract and qualify the actual running backend; do not attribute backend-only evidence to the live client.
- Authenticate through the existing server session. Keep API URLs same-origin and send the required CSRF and expected-account headers. No token or secret in `VITE_*`, source, logs or browser persistent storage.
- Backend authorizes every operation and warehouse. Hiding UI or detecting permissions is not proof of Sales role membership or a sales-only security boundary.
- Preserve document IDs, revisions and decimal quantities/prices as contract strings. Do not coerce them to JavaScript `number` or silently replace unsupported fields.
- No automatic Create/Update/Confirm/Cancel/Close retries, queued offline mutations, optimistic success, or replay after reauthentication. A dispatched write with an unknown result requires reconciliation.
- Keep unsaved input in memory for the first sample, partitioned by account and draft. Reauthentication for the same account may recover it within the living page; another account must not see it. Page reload/OS tab eviction durability is not promised.
- Mock data is visibly labeled and never silently substitutes for failed live calls. Clear or quarantine account-scoped caches on identity/permission changes; ignore responses from an obsolete session generation.

## Development and verification

- Follow [DEVELOPMENT_WORKFLOW](docs/engineering/DEVELOPMENT_WORKFLOW.md). Coordinate heavy work; reuse the existing backend/LocalDB. Do not restore/publish/replay historical backend suites for every UI edit or create per-agent dependency trees unnecessarily.
- Use the acceptance matrix to select affected checks. Reused evidence retains original source SHA, fixture and environment; missing evidence remains `NOT_VERIFIED` or `BLOCKED`. Required CI, real devices and Owner acceptance are distinct.
- Documentation changes need content, links, source trace and consistency checks; do not claim runtime PASS from document review. For implementation, use meaningful tests around routing, account boundaries, precise values and save outcomes rather than tests mirroring component code.
- Pin resolved dependencies and lockfile in MW-01A; controlled updates only. Apply Ant Design Mobile's documented React compatibility setup and verify overlays. Do not use dependency overrides to hide an unexplained compatibility failure.
- Caddy/Vite base paths, login return URLs, MVC assets, CSRF issuance and forwarded HTTPS must be verified together. Only `/m/` has SPA fallback; API errors and missing assets must not return `index.html`.
- Report actual checks, exact client/backend/artifact identities and limits. Preserve evidence and trial data; no blanket deletion of caches, LocalDB files or accepted artifacts.
