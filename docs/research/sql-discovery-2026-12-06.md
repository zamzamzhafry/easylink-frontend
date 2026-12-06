# SQL discovery and isolated testing baseline

## Found sources

The main Git worktree is `E:/Project/easylink-frontend`. The active worktree is
`improvement/2`, and `.gitignore:4` ignores `*.sql` except named exceptions.
Therefore local SQL files in the main repo do not automatically appear here or
in Git history. Earlier F2 audit's missing-schema claim applies to tracked
migrations in this worktree, not all files available on the host.

### Main repo, ignored local SQL

- `migration_standalone_account_auth.sql`: complete DDL for `auth_accounts` and
  `auth_account_group_scope`, including account/group foreign keys. Account ID
  is independent of employee ID; scope unique key is account + group.
- `migration_v2_auth_and_scanlog.sql`: employee auth/roles and revision queue.
  `requester_karyawan_id` is mandatory; reviewer points to employee, confirming
  the mismatch with the new unit-account contract.
- `migration.sql`: base shifts, groups, memberships, schedules and notes.
  It also inserts reference data; do not treat it as schema-only/idempotent seed.
- `migration_add_attendance_manual_hours.sql`, `migration_add_is_leader.sql`,
  `migration_scanlog_safe_events.sql`, and other incremental scripts exist.
- `docs/demo_easylinksdk 23_04_26.sql`: full April snapshot with row data,
  index ALTERs, AUTO_INCREMENT and FK ALTERs. Do not import its real rows for tests.
- `seed_test_dummy_data.sql`: found, deliberately not executed or copied.

### Tracked structure and other branches

- `docs/learning/demo_easylink clean structure export.md` already exists here.
  Revision queue DDL is at line 527. It is a navigation aid, not a complete
  runnable schema: keys/auto-increment from dump ALTERs must not be omitted.
- Git commit `7afd3fc` touched that structure document.
- Other-branch commit `c914566` contains
  `migrations/004_raw_scanlog_landing.sql`, a raw landing table for Option A.
  Do not cherry-pick it alone: it belongs to a different ingest/code contract.
- Git history also contains role/reset audit and narrowing migrations under
  `scripts/migration-task-*.sql`. They need branch/code alignment before use.

### SDK sibling

`E:/Project/sdk/database/` contains `demo_easylinksdk.sql`, numbered variants,
`karyawan.sql`, and `relasi_basen.sql`. These provide original machine/employee
schema leads. The searched backend/API sibling repos had no matching SQL files.
Their current deployment state was not inferred or changed.

## Safe fixture produced

`tests/fixtures/legacy-schema.sql` contains 22 empty table definitions and 61
DDL statements, selected from the April dump plus standalone-account DDL.

- Only CREATE TABLE and relevant ALTER TABLE statements.
- Includes keys, uniqueness, auto-increment columns and foreign keys.
- No INSERT rows, employee names, password values, biometric templates, source
  device rows, USE database selection or view definers.
- Source AUTO_INCREMENT counters are removed.
- No automatic migration, DB creation, target import, account seed or deployment.
- `.gitignore` exception is limited to this exact fixture; all other dumps stay
  ignored. No blanket unignore of SQL files.

Reproduce extraction from the main repo:

```text
node scripts/extract-test-schema.mjs E:/Project/easylink-frontend
node --test tests/schema-fixture.test.js
```

## What this fixture proves and does not prove

It proves that a versioned, privacy-safe historical schema contract can be
recovered for integration testing. Structural guards check DDL-only content,
account/group scope, employee-linked legacy revision and device/schedule keys.

It is NOT the current production schema, NOT a new approved-account workflow
migration, and NOT a complete current-app environment. Canonical views, recent
ingest ledgers, evolved flags and newer audit tables need an explicit overlay
aligned with their consuming code. April `scanlog_events` uses `event_time` and
`pin_raw`; another historical migration proposes `scan_time`/`pin` instead.
This drift is a reason to choose one tested profile, not combine scripts blindly.

No MariaDB/MySQL/Docker executable or DB service was found in the checked PATH
and service list. `C:/xampp` lacks a mysql server directory. SQL has therefore
not been executed by an engine here. Passing text guards is not import proof.

## Next testing setup

1. Use an isolated local test database/profile, never `demo_easylinksdk` production.
2. Import empty fixture and validate table/column/key contract using the actual
   chosen engine version. Keep incompatible profiles separate.
3. Add synthetic two-unit and HRD/admin data only, with test-only credentials
   provisioned securely. No copied production accounts/scan rows.
4. Apply and test additive account-attributed proposal/approval migrations with
   rollback. Prove pending cannot alter published schedules and approval is atomic.
5. Add shift-night/device-PIN-collision/absence/review parity fixtures, then
   benchmark bounded queries and scoped exports.

Production access/VM sync still requires separate verified schema and target
configuration. Discovered local DDL removes the historical-schema blocker, not
the live deployment and business-rule gates.
