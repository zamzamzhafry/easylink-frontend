# ADR-0003: Attendance Route Retains DB-Derived Status Source

## Status
Accepted

## Date
2026-06-11

## Decided
2026-06-11

## Context

During Candidate 1 grilling
(`docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md`),
the plan proposed routing all five attendance-consuming routes through one
`computeAttendanceDay()` seam (grill Rounds 1, 5, 7). Four of the five compute
status from raw scans + shift bounds. The fifth does not.

`app/api/attendance/route.js:93` derives `computed_status` from the DATABASE and
`tb_attendance_note` (note-driven review state: `note_status`, `reviewed_status`,
manual hours, manual approval). It also writes notes back
(`app/api/attendance/route.js:516+`, `tb_attendance_note` upsert). Its status is a
human-reviewed, persisted artifact — a different source of truth from a pure
scan-vs-shift computation.

The grill's Round 7 default ("all 5 routes break if the seam is deleted") is
therefore aspirational: forcing `attendance` through the pure seam would mean
pulling note-review and write-back logic into a module that is supposed to be
pure-of-I/O (grill Round 3 / ADR-0002).

## Decision

The `attendance` route KEEPS its DB-derived, note-aware status path. It does NOT
migrate onto `computeAttendanceDay()` for its persisted/reviewed status. If it
ever needs the pure baseline status (e.g. to show "computed vs reviewed"), it may
CALL the module for that baseline only, while the reviewed/persisted status stays
note-driven.

## Consequences

- The deletion test (grill Round 7) target becomes **4 routes + 3 exports**, not
  5+3. If `attendance` breaks on deleting the seam, scope was over-reached.
- The two status concepts stay explicitly separate:
  - computed (pure, scan-vs-shift) — owned by `computeAttendanceDay()` / ADR-0002
  - reviewed/persisted (note-driven) — owned by the `attendance` route + notes
- Avoids dragging write-back I/O into the pure domain module.

## Alternatives rejected

- Migrate `attendance` too (grill Round 1a / Round 7a): couples note-review +
  write-back into a pure module, breaks the I/O boundary, and conflates two
  distinct status definitions. Rejected.
