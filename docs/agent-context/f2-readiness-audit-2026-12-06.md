# F2 readiness audit

## Verdict

F1 checkpoints are locally validated. F2-F5 are not complete and must not be
labelled final/stable against the agreed product contract. This audit is
read-only; it does not change production auth or schema.

## Confirmed code gaps

- `app/api/schedule-revisions/route.js:71`: submit requires employee-linked
  account, incompatible with unit-only account.
- Same file, line 22: listing inner-joins requester employee; account-only
  proposals cannot be represented.
- `app/api/schedule-revisions/[id]/approve/route.js:38`: approval only changes
  request status; schedule payload is not applied.
- Same file, line 47: approver uses employee ID, not application account identity.
- `app/api/schedule/route.js:192`: set/clear/bulk directly mutate effective
  schedule without approval.
- Same file, line 244: per-member/per-date queries; not transactional as a batch.
- `app/api/schedule-revisions/[id]/reject/route.js:19`: no row lock or affected-row
  check; may report success for missing/processed request.
- `lib/auth-session.ts:454`: account ID exists separately; revisions do not
  use it.
- Same file, line 801: HR compatibility bypasses group scope; target policy needs
  explicit approver scope.
- `app/api/attendance/route.js:328`: device mirror joined by PIN only.
- Same file, line 309: scan groups calendar days, not approved shift instances.
- Same file, line 307: query driven by scans, not scheduled employee-days.

## Schema readiness

**Discovery update:** ignored local migrations and a full April SQL dump were
found in the main parent repo. A privacy-safe empty fixture now lives in
`tests/fixtures/legacy-schema.sql`. See
[SQL discovery](../research/sql-discovery-2026-12-06.md). Historical table DDL is
available; current production schema and engine import remain unverified.

The repository's `auth_group_shift_revision.sql` only adds shift fields and
`tb_user_group_access`. It does not define `tb_schedule_revision_requests` or
the application-account tables. The clean-slate migration does not establish
those legacy contracts either. Current target schema, column types, constraints
and live account bindings could not be verified: no DB listener/configuration
or EasyLink credential was available in this session.

Do not guess a migration against tables whose deployed definitions are unknown.
Do not grant an employee-linked identity just to satisfy a legacy revision route.

## Required next implementation slices

1. Inventory target schema and approval/account sample data read-only, using
   vault-managed credentials and the approved private target.
2. Add account-based requester/approver identities and scope with an additive
   migration and rollback that preserve historical employee-attributed records.
3. Introduce monthly proposal versions/diff and immutable submitted snapshot.
   Approved/published schedule is the effective read source; pending does not
   overwrite it. Prevent stale approval and self-approval by unit accounts.
4. Replace placeholder approval with transactional version validation, payload
   validation/application, audit and invalidation. Do not advertise a status-only
   approval as successful publication.
5. Route unit set/clear/import/bulk into draft proposals, not direct effective
   writes. Keep a reviewed admin-only compatibility/cutover path during migration.
6. Implement clarification as a separate account-attributed request/decision
   model; raw scan records are immutable evidence.
7. Prove scope on lookup, read, detail, write, export, approval and job status.
8. Reconcile per approved shift instance and device identity with fixtures before
   switching performance/report/export reads. Preserve reviewed status separately.
9. Define report KPI denominator/cutoff and source-of-truth synchronization per
   domain before enabling target writes.

## Remaining external/business gates

Local test-engine blocker is now resolved by `node:sqlite` in-memory sandbox.
See [testing profile](../testing-sqlite-sandbox.md). Existing production routes
and MySQL compatibility remain unverified; the sandbox is not an API cutover.

- Target DB schema and runtime access are unavailable, not a failed code test.
- Prototype/VM URL, deployment version and direction of synchronization are not
  established. No connection/sync/deploy performed.
- Scan pairing windows, absent finalization, retroactive revision policy,
  publication automatic vs manual, report KPI/cutoff and management scope remain
  unspecified in the accepted ADR.
- Autonomous execution does not turn missing evidence into authorization or
  an invented business rule. Do not claim end-to-end final/stable.

## Local results

- Commits `fb02988` and `faa2405`: shell/Daily Attendance and summaries/paginated
  refresh improvements.
- 90 unit tests and 23 production-local browser checks pass; typecheck/build pass.
- Remaining lint warning: dependency spread in shared pagination hook.
- Generated graph rebuilds are preserved in named stashes, not deleted or mixed
  into feature commits; graph HTML portability debt remains.

See [Master Finisher](../master-finisher-2026-12-06.md) and
[ADR-0004](../adr/0004-unit-access-and-approval-workflows.md).
