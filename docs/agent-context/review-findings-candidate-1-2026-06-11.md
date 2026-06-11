# Senior-Lead Review Findings — Candidate 1 Attendance Pipeline (2026-06-11)

**Status:** REVIEW FILED — awaiting user feedback before revision.
**Reviewer:** senior-lead pass over grill `docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md`.
**Evidence base:** live code at HEAD `4abb45b`; Graphify graph rebuilt to that HEAD (was stale 4 commits, 2024 nodes / 77 communities); CONTEXT.md; agent-restrictions; ADR-0001.

---

## TL;DR

The grill doc framed Candidate 1 as DRY/duplication cleanup. Live code shows it is a **correctness bug**: attendance status is computed five different ways with three different output vocabularies, and they DISAGREE on overnight shifts. That reframing changes six of the grill defaults and produces two ADRs.

---

## Finding 1 — Night-shift status disagreement (LIVE BUG, not drift)

Same karyawan, same overnight date can read different status across routes:

- `app/api/performance/route.js:156` — guards `!row.next_day` and SKIPS early-leave detection entirely on overnight shifts.
- `app/api/attendance/review/route.js:53` — wraps past midnight (`shiftOutM += 24*60`) and DOES flag early-leave.
- Net: night-shift worker leaving early → `normal` in performance, `pulang_awal` in review.

This is the central finding. The grill never names it.

## Finding 2 — Five classifiers, three vocabularies (not five copies of one)

- `app/api/attendance/review/route.js:43` — `buildStatus()`: overnight wrap + `tidak_hadir` + `double_punch` + 15-min threshold. Richest.
- `app/api/performance/route.js:140` — inline; 15-min; no overnight; no absent/double-punch.
- `app/api/report/route.js:60` — `buildNormalizedRows()`; same as performance + `LATE_THRESHOLD_MINUTES` const.
- `app/api/analytics/route.js:14` — fifth threshold copy; counts via `lateMinutes`/`earlyMinutes` (lines 202, 502); never emits the `terlambat`/`pulang_awal` vocabulary.
- `app/api/attendance/route.js:93` — does NOT classify; reads `computed_status` from DB + `tb_attendance_note` (different source of truth; also writes notes back at line 516+).

Implication: `attendance` should NOT migrate onto the pure seam → deletion-test target is 4 routes + 3 exports, not 5+3.

## Finding 3 — Phantom glossary reference

The grill header cited `docs/agent-domain-glossary.md` as glossary authority. That file **does not exist**. The real glossary is `docs/auth-domain-glossary.md` (auth-scoped only, no attendance terms). CONTEXT.md canonical-docs-map also points to `auth-domain-glossary.md`, confirming the grill reference is a dead link.

## Finding 4 — Graphify staleness flag was wrong-in-fact

`.graphify/branch.json` reported `stale=false` while `lastAnalyzedHead` was 4 commits behind HEAD. Rebuilt before relying on god-node/community evidence. Lesson: verify head parity, don't trust the flag.

## Finding 5 — TS-module default couples to a parked decision

Grill Round 2 default (`lib/domain/attendance-day.ts`) pairs the new seam with the repository pattern (Candidate 4), which is explicitly parked, and sits beside `lib/domain/attendance-read-model.ts` — a 1.4KB interface stub with zero runtime consumers. Building the load-bearing seam in TS makes its fate hostage to an unmade decision.

---

## Grill answers filed (defaults overridden where code contradicts)

Answers written inline in the grill doc. Summary:

- R1 (b) Mid + amendment: module input owns overnight normalization. KEEP default, hardened.
- R2 OVERRIDE -> (a) plain JS `lib/attendance-day.js`. Reason: Finding 5.
- R3 (a) inputs passed in + hardened contract `{shiftIn,shiftOut,nextDay,scans[],holidayMap,note?}`. KEEP default.
- R4 OVERRIDE -> (c) two-layer + `toQuickSummaryRow()`. Reason: exports differ on layout, own community.
- R5 OVERRIDE -> report -> performance -> review -> analytics -> attendance(last/likely no-migrate).
- R6 OVERRIDE -> (b) unit + per-route snapshots (night-shift/absent/double-punch fixtures). Reason: behavior intentionally changes.
- R7 OVERRIDE -> 4 routes + 3 exports break, NOT all 5. Reason: Finding 2.
- R8 all Y, promoted to CONTEXT.md (+ added status vocabulary term the doc omitted).
- R9 OVERRIDE -> two ADRs (not zero): ADR-0002, ADR-0003.

KEPT defaults: R1, R3, R8.

---

## Artifacts produced this review (NOT committed)

- `docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md` — answered inline, status flipped, glossary refs corrected.
- `docs/adr/0002-attendance-status-overnight-unification.md` — Proposed.
- `docs/adr/0003-attendance-route-db-status-source.md` — Proposed.
- `docs/CONTEXT.md` — "Attendance status vocabulary (canonical)" block added.
- Graphify graph rebuilt to HEAD `4abb45b`.

---

## Open questions for user feedback (drive the revision)

1. Ratify or reject the override on Round 2 (JS vs TS). If Candidate 4 is actually greenlit soon, TS may win.
2. Confirm `attendance` route stays on DB/note status (ADR-0003) vs full migration.
3. Confirm the 15-min lateness threshold is intended to be a single canonical constant (today copied 5x). Any route that should differ?
4. Decide overnight canonical behavior: adopt review's wrap everywhere (ADR-0002) — confirm this is the desired fix, since it changes performance/report/analytics output for night shifts.
5. Create `docs/agent-domain-glossary.md` for real, or keep attendance terms in CONTEXT.md and delete the dead reference?
6. Promote ADR-0002 / ADR-0003 from Proposed to Accepted, or revise first?
