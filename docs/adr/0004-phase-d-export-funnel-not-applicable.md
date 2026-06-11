# ADR-0004: Phase D (Export Funnel) Does Not Apply As Specified

## Status

Accepted

## Date

2026-06-11

## Decided

2026-06-11

## Context

The Candidate 1 grill
(`docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md`)
Phase D and Round 7 assumed three export modules each build their own
near-canonical "Quick Summary row", and that funnelling them through a single
`toQuickSummaryRow()` projection would make the deletion test land on
"4 routes + 3 exports".

Phase B/C delivered `lib/attendance-day.js` with `computeAttendanceDay()` and
`toQuickSummaryRow()`. Before executing Phase D, the export surface was mapped
against live code at HEAD. The premise does not hold.

### Verified facts (live code)

- `lib/export-excel.js` exports `exportAnalyticsExcel`, `exportPerformanceExcel`,
  `exportReportExcel`. `lib/export-pdf.js` exports the PDF equivalents. These
  consume already-computed API route payloads (`data.summary`,
  `data.drilldown.rows`, `data.bradfordFactors`, `data.series`...). They build NO
  Quick Summary row and classify NO attendance status.
- The actual Quick Summaries export path is `lib/quick-summaries-export.js`,
  consumed only by `app/.../page.jsx`. Its row is a karyawan x MONTH punch GRID:
  `{ employee, cells: { 'YYYY-MM-DD': { punch_times, count } } }`. It has no
  status field.
- `app/api/schedule/quick-summaries/route.js` emits that grid and performs NO
  status classification (it is a punch-times view, not a status view).
- `toQuickSummaryRow()` projects ONE attendance day (one karyawan x one date)
  with a status. It does not compose with the multi-date punch grid, and the grid
  has no status duplication to consolidate.

### Conclusion

There is no status-classification duplication in the export/quick-summaries path
to remove. Phase D as written would force a single-day status projection into a
multi-date punch-grid presenter that neither needs nor wants it (gold-plating a
wrong fit).

## Decision

1. Phase D (funnel three exports through the canonical row) is CANCELLED as
   specified. Export modules and `lib/quick-summaries-export.js` stay as-is.
2. The deletion test (grill Round 7) is corrected: deleting
   `classifyAttendanceStatus()` / `computeAttendanceDay()` breaks the FOUR
   migrated routes directly (`report`, `performance`, `attendance/review`,
   `analytics`). Exports break only TRANSITIVELY, because they render route
   payloads -- not because they import the seam. There is no "+3 exports"
   direct-import coupling.
3. `toQuickSummaryRow()` is retained as a thin, tested projection for any FUTURE
   single-day export surface, but is not wired into the current exports.

## Consequences

- The seam's load-bearing target is the four routes. That is sufficient to earn
  its keep (it removed five divergent classifiers and the night-shift bug).
- If a future "computed status per day" export is built, it should consume
  `computeAttendanceDay()` + `toQuickSummaryRow()` then.
- Supersedes the Phase D / Round 7 "+3 exports" expectation in the grill doc.

## Alternatives rejected

- Force the exports onto `toQuickSummaryRow()`: bends a pure single-day seam into
  a multi-date grid presenter; adds surface for no correctness gain. Rejected.
- Extend the seam with a grid-aware builder now: speculative; no current consumer
  needs per-day status in the Quick Summaries grid. Rejected (YAGNI).
