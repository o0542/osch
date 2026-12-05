# Roadmap — Login recovery

- [x] Reproduce school manager sign-in and repair session/account verification.
- [x] Verify manager access, refresh, logout and rejected sign-in; run regression tests.

# Roadmap — Central permission engine

- [ ] Apply one shared permission-aware button mechanism across all modules, including dialogs and imports/exports.
- [ ] Test View-only, View/Add/Edit and View/Add/Edit/Delete controls against the central policy and verify available browser flows.

- [x] Consolidate operation resolution and batch identity checks in the central authorization engine, preserving existing guards.
- [x] Add independent Import grants and enforce Import plus actual writes on both insert-only import paths; their buttons reuse the server registry.
- [x] Verify regression coverage, authenticated-function registry completeness and signed-out phone/desktop protection.
- [ ] Verify saved role changes, assignments and imports while signed in — blocked: the externally configured sign-in has no available session in this sandbox; existing .env and backend connection are unchanged.

# Roadmap — Import schdata archive modules

- [x] Inspect archive modules for compliance with project rules (currency, CSV, print, config domains, branding, RLS/grants)
- [x] Copy missing lib/component/test files for the 12 new modules
- [x] Register new modules in the portal module registry
- [x] Build database: apply new tables via Lovable migration tool (GRANTs + RLS, no seed-on-load)
- [x] Run tests + typecheck, fix errors in parallel (198/198 tests, 0 type errors)
- [x] Verify build OK and portal renders new modules (landing page verified in browser)

# Roadmap — Unified school governance

- [ ] Audit module dependencies, central settings, authorization and live database policies; record baseline.
- [ ] Centralize configuration and authorization gaps with dependency-aware changes.
- [ ] Enforce tenant-safe configuration and connected record contracts through migrations where necessary.
- [ ] Add regression coverage and run applicable tests and browser workflows.
- [ ] Document evidence, migration status and remaining limitations.

# Roadmap — Distinct module operations

- [x] Enforce separate View, Add, Edit, Delete and Export grants, including saved role updates and assignments.
- [x] Check record identity for mixed saves and enforce export permissions across module downloads.
- [x] Add regression tests and verify available flows; signed-out desktop/mobile protection checked and full regression suite passed.
- [ ] Verify authenticated permission changes and assignment CRUD against hosted data — blocked: existing external sign-in has no available test session.

# Roadmap — Custom role and operation management

- [x] Extend existing role management with super-admin-only role, permission and assignment CRUD without replacing built-in controls.
- [x] Enforce custom operation policies on the server and mirror allowed module access in the portal.
- [x] Test protected roles, permission changes, assignment and deletion safeguards; verify signed-out protection and mobile entry page.
- [x] Preserve .env and use the existing versioned people-settings save; no schema migration or connection replacement.
- [ ] Verify create/edit/assign/revoke/delete against the existing hosted database while signed in as Super Admin — blocked: no managed session or approved sign-in is available for this externally configured project. Public branding has a pre-existing hydration mismatch; its visible desktop/mobile rendering was checked.

# Roadmap — Module configuration audit (14 modules)

- [x] Periods/years/classes/levels/genders from the academic calendar, class registry and Operations lists (Lessons, Results, Performance Tracker, Exams, Timetable, Students, Fees, Invoices).
- [x] Finance: configured currency labels and payment methods; one shared payment path for Fees & Invoicing and Invoices; coverage check; calendar guards.
- [x] Operations/People: Students, Library, Messaging, Publicity, Staff schedule types validated against configuration; roles via getRoles.
- [x] Academic rules: pass mark, default score, grade bands, assessment types shared across Results, Performance Tracker, Exams, Lessons, Assignments, Timetable.
- [x] Parent Communication hub (guardian contacts from Students, announcements from Messaging, circulars from Publicity).
- [ ] Signed-in check of the changed pages — blocked: no test sign-in is available for this externally managed backend.
- [ ] Not changed (each needs a database change or a new setting, awaiting the user's go-ahead): invoice line items and individual payment records are not stored; invoice numbers are recomputed by list position; landing page ignores "show gallery" (public visitors cannot read settings); Performance Tracker risk thresholds save outside the shared settings path; library book categories, circular numbering and invoice status names have no configuration list yet.

# Roadmap — Authentication and enterprise service audit

- [ ] Audit all requested service capabilities and document concrete gaps.
- [ ] Consolidate server database construction and safe read retries; add shared RPC version and privacy-safe logging.
- [ ] Run regression tests and verify API headers, rejected versions and login protection in the browser.
- [ ] Replace browser authentication dependencies with a private server adapter and encrypted cookies; preserve existing identities and RLS (user selected this scope).
- [ ] Deliver transactional/idempotent writes and durable integration outbox where needed — requires identified write migrations after audit.
