# ADR-0002: Unify Attendance Status Classification (Overnight + Absent/Double-Punch)

## Status
Accepted

## Date
2026-06-11

## Decided
2026-06-11

## Context

The attendance status pipeline is computed independently in five places, and the
copies have DIVERGED into materially different algorithms — not just duplicated
formatting. Verified against live code at HEAD `4abb45b`:

- `app/api/attendance/review/route.js:43` — `buildStatus()`. Richest copy:
  overnight wrap (`shiftOutM += 24*60`), `tidak_hadir` (absent), `double_punch`,
  15-minute lateness threshold.
- `app/api/performance/route.js:140` — inline. 15-min threshold, but
  `app/api/performance/route.js:156` guards `!row.next_day` and therefore SKIPS
  early-leave detection entirely on overnight shifts. No absent, no double-punch.
- `app/api/report/route.js:60` — `buildNormalizedRows()`. Same shape as
  performance, `LATE_THRESHOLD_MINUTES` constant, `next_day` cast.
- `app/api/analytics/route.js:14` — a fifth threshold copy; counts via
  `lateMinutes`/`earlyMinutes` (lines 202, 502) and never emits the
  `terlambat`/`pulang_awal` vocabulary.
- `app/api/attendance/route.js:93` — does not classify; reads `computed_status`
  from the DB + `tb_attendance_note` (covered separately by ADR-0003).

### The defect this ADR addresses

Because `performance`/`report` skip early-leave on `next_day` shifts while
`review` wraps past midnight, the SAME karyawan on the SAME date can read
`normal` in performance and `pulang_awal` in review. This is a correctness bug,
surfaced during the Candidate 1 grilling
(`docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md`,
Rounds 1, 5, 6).

## Decision

Adopt `review`'s superset algorithm as the canonical classifier, exposed by a
single pure function `computeAttendanceDay()` (see grill Round 2/3 — plain JS at
`lib/attendance-day.js`, inputs passed in). The canonical status vocabulary is:

    normal | terlambat | pulang_awal | tidak_hadir | double_punch

Overnight (`next_day`) normalization lives INSIDE the module's input contract so
every caller inherits identical overnight handling.

## Consequences

- `performance`, `report`, and `analytics` outputs CHANGE for overnight shifts.
  This is the intended fix, not a regression — but it is a behavior change with a
  real blast radius and MUST ship with pinned per-route snapshots
  (grill Round 6) including a night-shift, an absent, and a double-punch fixture.
- Per `docs/agent-restrictions.md` §6, attendance-computation rule changes require
  docs updates in the same task: promote the status vocabulary to
  `docs/CONTEXT.md` (grill Round 8).
- Reverting is cheap if each route migrates as its own commit (grill Phase C).
- The 15-minute lateness threshold is the SINGLE canonical constant, exported from lib/attendance-day.js as LATE_THRESHOLD_MINUTES. No route keeps its own copy (today it is duplicated 5x: app/api/performance/route.js:140, app/api/report/route.js, app/api/analytics/route.js:14, app/api/attendance/review/route.js:51, plus DB-side). A future route needing a different threshold (e.g. a stricter rule for one karyawan group) passes it as an OPTIONAL input parameter — never by re-copying the literal.
- Rollout guardrails: (1) per-route snapshots must include at least one night-shift-with-early-leave fixture; (2) each migration commit message says "behavior change for overnight shifts per ADR-0002" so the diff is searchable; (3) ship a brief ops release-note line, since night-shift attendance numbers shift after rollout.

## Alternatives rejected

- Keep five copies and only de-duplicate formatting: leaves the night-shift
  disagreement live. Rejected.
- Adopt the simpler performance/report algorithm as canonical: would silently
  drop `tidak_hadir`/`double_punch` that review depends on. Rejected.
