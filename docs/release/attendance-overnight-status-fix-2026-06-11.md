# Release Note - Attendance Status: Overnight Shift Fix (ADR-0002)

**Date:** 2026-06-11
**Scope:** Attendance status classification (report, performance, analytics heatmap, attendance review).
**Type:** Behavior change (bug fix). Private network only.

## What changed

Attendance status is now computed by a single canonical engine
(`lib/attendance-day.js`, `classifyAttendanceStatus`). Previously the same
status was computed five different ways across routes; they disagreed on
overnight (night) shifts.

## Operator-visible impact

- On NIGHT shifts that cross midnight, employees who leave early are now
  correctly flagged `pulang_awal` (early leave). Previously the Report,
  Performance, and Analytics surfaces SKIPPED early-leave detection for night
  shifts and showed them as on-time.
- After rollout, night-shift attendance numbers (early-leave counts, punctuality
  metrics, analytics heatmap cells) will SHIFT for affected employees. This is
  the intended correction, not a regression.
- Day-shift numbers are unchanged.
- The Attendance route's reviewed/persisted status (note-driven) is unaffected
  (see ADR-0003).

## If someone asks "why did the night-shift numbers change?"

Point them to `docs/adr/0002-attendance-status-overnight-unification.md`.

## Rollback

Revert the four route commits (each tagged "behavior change for overnight shifts
per ADR-0002" in its message) plus the `lib/attendance-day.js` seam. No DB or
schema change is involved.
