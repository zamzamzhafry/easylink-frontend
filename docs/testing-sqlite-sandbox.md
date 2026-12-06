# SQLite unit workflow sandbox

## Purpose

Remove the local database-engine blocker for relational workflow development.
The sandbox uses SQLite in memory, synthetic data and an explicit test schema.
It does not replace the application's MySQL pool or translate production SQL.

## Run

Use the validated Node 24 runtime with built-in `node:sqlite`:

```text
npm run test:db
npm test
```

No npm dependency, daemon, Docker, port, credential or persistent database file
is required. Every test creates an isolated database and closes it afterward.
The current runtime emits an experimental SQLite warning; this is test tooling,
not a production dependency. Other Node versions are not validated here.

## Files and profile

- `tests/fixtures/unit-sandbox.sql`: SQLite-specific test schema with foreign
  keys, uniqueness, checks and immutable raw scan/submitted snapshot triggers.
- `tests/helpers/unit-sandbox.cjs`: test-only prepared SQL and transactional
  workflow harness; never imported by application/runtime modules.
- `tests/unit-sandbox.test.js`: executable contract and negative-path assertions.
- `tests/fixtures/legacy-schema.sql`: separate historical MariaDB DDL fixture.
  Do not import it into SQLite or mistake the sandbox for dialect parity proof.

Synthetic profile: Unit A and Unit B, one independent account per unit, HR
account scoped to both, no-scope account, two employees and two devices sharing
PIN `7`. Three scans include an overnight pair. There are no passwords or real
employee/device records; the harness bypasses login intentionally and tests
account IDs already authenticated by a hypothetical caller.

## Behavior proved

- Schema imports into the real SQLite engine with foreign keys enabled.
- Unit account cannot read/submit another unit; no-scope account fails closed.
- Proposed schedule is not effective until HR approves and publishes.
- Existing publication remains effective during a pending revision.
- Submitted snapshot cannot be edited; stale proposals cannot overwrite a newer
  publication and repeated publication is rejected.
- Publication, status and audit share a transaction; injected audit failure
  rolls back publication and preserves the previous version.
- Device serial plus PIN disambiguates employees; raw scans cannot be changed.
- Clarification has an independent HR decision and does not alter raw scans
  or publish a schedule.

The harness uses explicit publication after approval as a test scenario, not a
new product decision about automatic vs manual publication. `day`/`night` are
synthetic shift labels, not a complete attendance calculation policy.

## Not proved yet

### Browser exercise added

With the frontend production build running on loopback port 3000:

```text
npm run test:db:browser
```

The browser test starts an ephemeral loopback-only SQLite backend and forwards
only login/attendance/static UI GETs from the existing app. API requests never
reach the MySQL/production backend. Login uses a generated, temporary dummy
password, an in-memory scrypt hash and separate HttpOnly sandbox cookie. Password,
hash and tokens are not printed, persisted, or included in screenshots/traces.

Playwright exercises wrong password, Unit A login/data isolation, forbidden
cross-unit read/approval, logout, Unit B login and HR login/approval/publication.
Chrome DevTools Protocol Runtime/Network events record uncaught exceptions and
API paths/statuses only. Desktop/mobile screenshots are captured after login,
with the account visibly labelled SQLite TEST ONLY.

This exercised the real login/sidebar/attendance UI, but a test-only auth backend
and display-only sample scan projection. It does NOT validate the existing
MySQL auth/login endpoint or claim correct shift computation/reporting.

The exercise exposed stale sessionStorage on logout, causing login to redirect
back to root with cached user state. Sidebar now calls `resetSessionCache()`
before navigating to login; account-switch/logout is a browser regression guard.

### Remaining target gaps

- Existing Next.js API routes, cookies, real login or role derivation.
- Actual MySQL SQL, engine-specific transactions, locks, JSON/date/collation
  behavior, concurrent writers or production migration compatibility.
- Approved schedule UI, actual exporters/dashboard KPI parity or VM sync.
- Attendance pairing/absence finalization: scans here prove identity mapping,
  not the unresolved business rules for shift boundaries.

Next: integrate a shared workflow service and real adapter behind guarded routes,
then use the same behavioral cases against MySQL before any production cutover.
The test-only model does not make the legacy status-only approval endpoint ready.
