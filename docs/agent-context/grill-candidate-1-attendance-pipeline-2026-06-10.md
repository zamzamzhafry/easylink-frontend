# Grill — Candidate 1: Attendance Status Pipeline (2026-06-10)

**Status:** ANSWERED by senior-lead review (2026-06-11). Defaults overridden where live code contradicts them. Graphify graph rebuilt to HEAD 4abb45b before review.
**Related skill:** `improve-codebase-architecture` (grilling phase) + `grill-with-docs`.
**Architecture review:** `C:\Users\TECHNE~1\AppData\Local\Temp\architecture-review-20260610-230959.html`
**Domain glossary:** `docs/CONTEXT.md` (attendance status vocabulary) + `docs/auth-domain-glossary.md` (auth-scoped terms only).
**ADR baseline:** `docs/adr/0001-auth-identity-resolution-and-capability-model.md`

> Confirmed sequence: **Candidate 1 → Candidate 2 → Candidate 3.** Candidate 6 deferred (only Windows machine → hop-b ingest piece remains; revisit later).

---

## How to use this document

Answer each round inline (write under `**Your answer:**`). Skip any round you do not have a strong opinion on — defaults are marked `[default]` and the implementation will follow them if you leave a round blank. Rounds are ordered so earlier answers unblock later ones. The **Important sequences** section at the bottom maps each answer to the implementation step it unlocks.

Glossary terms used in this doc match `docs/CONTEXT.md` (attendance) and `docs/auth-domain-glossary.md` (auth) exactly: _subject_, _karyawan_, _holidayMap_, _tb_scanlog_, _Quick Summaries_, _canonical role_, _capability_, _seam_, _deep_, _deletion test_, _locality_, _leverage_.

---

## Round 1 — Scope cut for `computeAttendanceDay()`

The attendance status pipeline today is duplicated 5× across `attendance`, `performance`, `analytics`, `report`, `attendance/review` routes. Today's stages, in order:

1. Shift resolution (which shift applies on this date for this karyawan, considering schedule revisions and holidays).
2. Scan pairing (which `tb_scanlog` events pair to that shift's expected in/out).
3. Status classification (on-time, late, early-leave, absent, day-off, holiday, etc.).
4. Icon inference (`SHIFT_ICON_MAP` / `inferShiftIconKey`).
5. Quick Summary row shape (the canonical export-friendly object).

Which cut should the new module own?

- **(a) Wide** — all five stages behind one seam. Maximum locality. Risk: large surface; touches `holidayMap`, schedule revisions, and scan-event shape simultaneously.
- **(b) Mid [default]** — stages 2–5. Shift resolution stays in `lib/schedule-helpers.js` and is _passed in_. Cleaner boundary; smaller first migration.
- **(c) Narrow** — stages 3–4 only. Pair resolution and shift resolve stay where they are. Smallest change, smallest payoff.

**Your answer:** (b) Mid — with one binding amendment.

**Why / notes:** (b) is correct, but the doc's framing ("shift resolution stays in schedule-helpers and is passed in") rests on a false premise verified against live code: shift resolution is NOT centralized today. `attendance/review` resolves overnight shifts inline (`buildStatus` wraps `shiftOutM += 24*60`, app/api/attendance/review/route.js:53), while `performance` reads pre-joined `jam_masuk/jam_keluar` and never wraps — it guards `!row.next_day` and skips early-leave entirely (app/api/performance/route.js:156). So "passed in" must mean a NORMALIZED, overnight-aware shift context (`{ shiftIn, shiftOut, nextDay }`), not raw SQL columns; otherwise we re-import the night-shift divergence into the new module. The module's input contract owns overnight normalization + scan pairing. Reject (a): dragging all of `lib/schedule-helpers.js` (18KB, its own Graphify community) into migration #1 is too wide. Reject (c): stages 3–4 only leaves divergent pairing/overnight logic scattered — no payoff.

---

## Round 2 — Module shape and location

Once scope is fixed, the new code needs a home and a shape.

- **(a) `lib/attendance-day.js`** — flat JS module, one exported function plus a few helpers, matches today's `lib/*-helpers.js` style.
- **(b) `lib/domain/attendance-day.ts` [default]** — TypeScript, lives next to the existing `lib/domain/attendance-read-model.ts` interface. Pairs with Candidate 4 if you later decide to build the repository adapters.
- **(c) `lib/attendance/` folder** — split into `compute.ts`, `classify.ts`, `pair.ts`, `icon.ts`. Higher ceremony, easier to test in isolation, more files to navigate.

**Your answer:** DISOBEY DEFAULT → (a) `lib/attendance-day.js` (plain JS).

**Why / notes:** Default (b) `lib/domain/attendance-day.ts` quietly couples Candidate 1 to a DEFERRED decision. `lib/domain/attendance-read-model.ts` is a 1.4KB interface stub with zero runtime consumers, and the repository pattern (Candidate 4) it pairs with is explicitly parked. All 5 callers are `.js`. Building the load-bearing seam in TS next to a stub means the seam's fate is hostage to a decision nobody has made. Ship plain JS matching the existing `lib/*-helpers.js` convention (CONTEXT.md: "Shared runtime logic lives in lib/\*_"). Promote to `lib/domain/_.ts` LATER, in one mechanical move, IF Candidate 4 is greenlit. Reject (c) folder split — premature ceremony for ~1 exported function + 2 helpers.

---

## Round 3 — Treatment of `holidayMap` and schedule revisions

The current attendance pipeline reads `holidayMap` and schedule revisions as ambient inputs. Both are cross-cutting and were the source of the April 2026 refactor pain.

- **(a) Inputs passed in [default]** — caller hands the module a `holidayMap` and a resolved schedule context. The module is pure of I/O. Easiest to test; pushes the fetch cost to the caller.
- **(b) Module fetches** — module knows how to load `holidayMap` and schedule context from the DB given a date range and karyawan set. Caller is thinner; module owns the read cost.
- **(c) Hybrid** — accepts either an already-built context object _or_ a loader function. Flexible, more surface.

**Your answer:** (a) Inputs passed in — agree with default, with a hardened contract.

**Why / notes:** Only testable choice and the one the architecture wants (pure of I/O). Mandate the contract: `computeAttendanceDay({ shiftIn, shiftOut, nextDay, scans[], holidayMap, note? }) -> attendanceDay`. The function owns the overnight wrap and the 15-min threshold (today copied 5×: app/api/performance/route.js:140, app/api/report/route.js:60, app/api/attendance/review/route.js:51, app/api/analytics/route.js:14, plus DB-side at app/api/attendance/route.js:93). Caller does all DB reads. Reject (b) module-fetches: kills unit testability, fights the restriction against blind read fan-out (AGENTS.md repo defaults). (c) hybrid loader = needless surface.

---

## Round 4 — Quick Summaries shape

`lib/quick-summaries-export.js`, `lib/export-excel.js`, `lib/export-pdf.js` each build their own near-canonical Quick Summary row. Candidate 1 can either:

- **(a) Emit the canonical Quick Summary row directly [default]** — `computeAttendanceDay()` returns the exact shape the export modules consume. Exports become projections of the canonical row. Locks the shape.
- **(b) Emit a structured attendance day; exports project to their row** — module returns a richer object; each export keeps its own row builder. More duplication preserved but exports can drift in formatting independently.
- **(c) Two-layer** — module emits the structured day; a single `toQuickSummaryRow()` adapter sits between it and exports. One projection function, three consumers.

**Your answer:** DISOBEY DEFAULT → (c) two-layer: structured attendance day + single `toQuickSummaryRow()` adapter.

**Why / notes:** Default (a) "emit the canonical row directly" over-locks the domain to a presentation shape. The 3 export modules legitimately differ on FORMATTING, not data: `export-pdf.js` (13.8KB) wants landscape/min-margins, `export-excel.js` (13.2KB) wants its own column widths, `quick-summaries-export.js` uses compact `DD + short day` headers (current-project-context.md April-2026 notes). They live in their own Graphify community (cohesion 0.07, `buildQuickSummariesTableColumns` et al). Force one row shape into the domain and presentation concerns leak inward. (c) gives ONE projection function, three consumers — still satisfies the deletion test (Round 7) while letting layout drift stay where it belongs. (b) preserves duplication; rejected.

---

## Round 5 — Migration order across the 5 routes

Once the module exists, five routes need to migrate. Which order?

- **(a) Read-only first** — `analytics` → `performance` → `report` → `attendance` → `attendance/review`. Lowest-risk routes prove the seam before the write-adjacent ones.
- **(b) Highest-duplication first [default]** — pick the route whose `buildStatus` copy has drifted least and use it as the reference; migrate it; then migrate the route most divergent from it last so we catch every divergence as a deliberate decision.
- **(c) Most-painful-bug-locus first** — start with whichever route last had a status-classification bug, since that is where confidence is lowest.

**Your answer:** DISOBEY DEFAULT → reference = `report`; order = report → performance → review → analytics → attendance(LAST, likely no-migrate).

**Why / notes:** `report` (`buildNormalizedRows`, app/api/report/route.js:60) is the cleanest named copy → reference. `performance` is near-identical → proves the seam absorbs a 2nd caller with zero shape change. `review` is the HARD case (overnight wrap + `tidak_hadir` + `double_punch`, app/api/attendance/review/route.js:43) → forces the module to grow the superset vocabulary deliberately. `analytics` consumes only `lateMinutes`/`earlyMinutes` (app/api/analytics/route.js:202) → may just call the module for raw deltas. `attendance` reads DB `computed_status` + `tb_attendance_note` (app/api/attendance/route.js:93) — a DIFFERENT source of truth; migrate last and probably DON'T (see Round 7 / ADR-0003). Default (b) "highest-duplication first" lands here anyway, but the doc undercounts the divergence as drift when it is a live bug.

---

## Round 6 — Test strategy

The skill forbids removing failing tests. What level of new test coverage should land with the module?

- **(a) Pure unit tests on `computeAttendanceDay()` only [default]** — table-driven fixtures of `(shift, scans, holidayMap, schedule)` → expected day. Routes get no new tests; existing route behavior is the regression check at runtime.
- **(b) Unit + one integration per route** — additionally pin each route's output before/after migration with a snapshot.
- **(c) No new tests** — rely on `npm run typecheck` and `npm run build` plus manual verification. Fastest, riskiest.

**Your answer:** DISOBEY DEFAULT → (b) unit + one pinned snapshot per migrated route.

**Why / notes:** (a) "pure unit only" is too thin GIVEN that this migration intentionally CHANGES behavior: unifying overnight handling makes a night-shift worker who currently reads `normal` in performance read `pulang_awal` (matching review). Pure unit tests on the new module won't surface that a route's output legitimately shifted. Pin each route's pre-migration JSON on known fixtures — include one night-shift, one absent, one double-punch karyawan — so the intended behavior change shows up as a reviewable diff, not a silent regression. No `npm test` script exists (agent-restrictions §2), so implement snapshots as fixture-diff scripts gated by typecheck/build. Table-driven unit fixtures on the module too. (c) no-tests is reckless while collapsing 5 divergent algorithms.

---

## Round 7 — Deletion test (sanity)

The skill defines a module as earning its keep if deleting it breaks several callers in a way they cannot independently survive. Before we commit:

**Question:** If `computeAttendanceDay()` were deleted six months after migration, what is the minimum number of routes that should break? (The answer also tells us whether we cut too narrow.)

- **(a) All 5 attendance-consuming routes [default]** — confirms the seam is load-bearing.
- **(b) 5 routes plus the 3 export modules** — confirms exports are also routed through the canonical shape (i.e. Round 4 picked (a) or (c)).
- **(c) Fewer than 5** — signals the cut is too narrow; revisit Round 1.

**Your answer:** 4 routes break DIRECTLY. NOT all 5; and NOT "+3 exports" by import (corrected post-migration).

**Why / notes:** If `attendance` correctly keeps its DB/note-driven `computed_status` path (ADR-0003), it MUST NOT break when `computeAttendanceDay()` is deleted — it never consumed it. Claiming "all 5" is aspirational and would mean we wrongly pulled note-review logic into the wrong seam. Load-bearing target: `report`, `performance`, `review`, `analytics` + all 3 exports (via `toQuickSummaryRow`). That is option (b) minus the `attendance` route. If `attendance` ALSO breaks on deletion, scope was over-reached — revisit Round 1. CORRECTION (2026-06-11, ADR-0004): empirically only the four migrated routes import the seam; exports do NOT import it (they render route payloads) so they break only TRANSITIVELY. The +3-exports direct coupling never existed - the quick-summaries path is a punch grid with no status. See docs/adr/0004-phase-d-export-funnel-not-applicable.md.

---

## Round 8 — Glossary updates to `docs/CONTEXT.md`

Per `grill-with-docs`, terms that crystallize here should be promoted into the canonical context. Candidates to add:

- `computeAttendanceDay` — the canonical attendance computation seam.
- `attendance day` — the unit produced (one karyawan × one date).
- `Quick Summary row` — canonical export row, sourced from the attendance day.

**Should any of these be added to `docs/CONTEXT.md` glossary?** Mark Y/N and add notes:

- `computeAttendanceDay` → **Y**. Canonical attendance computation seam. Add to docs/CONTEXT.md.
- `attendance day` → **Y**. The unit produced: one karyawan × one date.
- `Quick Summary row` → **Y**, defined as a PROJECTION of attendance day via `toQuickSummaryRow()` (per Round 4c).
- ttendance status vocabulary → **Y** (doc omitted this; it is the ROOT of the divergence). Canonical set: `normal | terlambat | pulang_awal | tidak_hadir | double_punch`.

> Reviewer note (RESOLVED): the original header cited `docs/agent-domain-glossary.md` as glossary authority — it never existed. Real glossary is `docs/auth-domain-glossary.md` (auth-scoped only). Attendance terms were promoted to `docs/CONTEXT.md` in this review.

---

## Round 9 — Load-bearing rejections (ADR candidates)

If you reject any direction above in a way that locks the team out of a future option, that rejection is load-bearing and earns an ADR. Examples:

- Rejecting Round 1 option (a) means we commit to keeping shift resolution in `schedule-helpers.js` — ADR-worthy if the team has ever debated unifying them.
- Rejecting Round 4 option (a) means exports remain free to drift — ADR-worthy if Quick Summaries are a contract surface.

**Any rejection here you want recorded as an ADR? List which rounds and why:**

**Your answer:** Open TWO ADRs (not zero).

**Why / notes:** ADR-0002 — Unify overnight + absent/double-punch classification. Adopting review's richer algorithm as canonical CHANGES performance/report/analytics output for night shifts (proven divergence at app/api/performance/route.js:156 vs app/api/attendance/review/route.js:53). Behavior change with real blast radius → must be recorded, not buried in a refactor PR (agent-restrictions §6: attendance computation rule changes require docs). ADR-0003 — `attendance` route retains DB `computed_status` + `tb_attendance_note` as its status source. Rejecting Round 1(a)/Round 7(a) locks attendance + notes onto a separate path; load-bearing per the doc's own deletion-test logic. Round 2 (JS-not-TS) and Round 4 (two-layer) are REVERSIBLE → notes, not ADRs. Drafts written: docs/adr/0002-attendance-status-overnight-unification.md, docs/adr/0003-attendance-route-db-status-source.md.

---

## Important sequences

This is the dependency-ordered roadmap. Each step lists which rounds must be answered before it can start. Read top-to-bottom; later steps inherit answers from earlier rounds.

### Phase A — Decisions only (no code)

1. **A1. Lock scope.** Requires Round 1.
   → Defines what `computeAttendanceDay()` does and does not own.
2. **A2. Lock module shape and location.** Requires Round 2.
   → Decides `lib/attendance-day.js` vs `lib/domain/attendance-day.ts` vs `lib/attendance/` folder.
3. **A3. Lock I/O boundary.** Requires Round 3.
   → Decides whether the module fetches its own inputs or receives them.
4. **A4. Lock canonical output shape.** Requires Round 4.
   → Decides whether the module emits the Quick Summary row directly.
5. **A5. Promote terms to CONTEXT.md.** Requires Round 8.
   -> PARTIALLY DONE (2026-06-11 review): the `Attendance status vocabulary (canonical)` block already landed in `docs/CONTEXT.md` (computeAttendanceDay, attendance day, Quick Summary row, status set normal|terlambat|pulang_awal|tidak_hadir|double_punch). Next agent: do NOT redo. The dead `docs/agent-domain-glossary.md` reference was removed; glossaries are now `docs/CONTEXT.md` (attendance) + `docs/auth-domain-glossary.md` (auth).
   → Land glossary updates before any route migrates so PRs reference canonical names.
6. **A6. Open ADR(s) if any rejection is load-bearing.** Requires Round 9.

### Phase B — Build the seam (single PR)

> Blocked until: A1, A2, A3, A4 are answered.

1. **B1. Create the new module.** File created at the location chosen in A2, with the scope chosen in A1, the I/O contract chosen in A3, and the output shape chosen in A4.
2. **B2. Move shared sub-helpers.** Consolidate `SHIFT_ICON_MAP` and `inferShiftIconKey` (currently duplicated 3× in `lib/`) into the new module or its sub-files. Old locations become re-exports for one release cycle.
3. **B3. Add unit tests** per Round 6 choice.
4. **B4. Run `npm run typecheck` + `npm run build`. No `npm test`.** Repo rule per `AGENTS.md`.

### Phase C — Migrate routes one by one

> Blocked until: B1–B4 land. Migration order from Round 5.

For each route in order:

1. **C.x.1. Replace inline pipeline with `computeAttendanceDay()` call.**
2. **C.x.2. Verify response shape unchanged.** Manual diff against pre-migration response on a known karyawan + date range.
3. **C.x.3. Delete the route's local copy of `buildStatus` / icon helpers.**
4. **C.x.4. Run typecheck + build.** Land as its own commit so revert is cheap.

Routes, in the order Round 5 selects (reference-first, hard-case-before-divergent):

1. `app/api/report/route.js` - reference copy (`buildNormalizedRows`).
2. `app/api/performance/route.js` - near-identical; proves seam absorbs a 2nd caller.
3. `app/api/attendance/review/route.js` - hard case; forces overnight wrap + `tidak_hadir` + `double_punch` into the module.
4. `app/api/analytics/route.js` - consumes raw deltas (`lateMinutes`/`earlyMinutes`) only.

**Out of scope per ADR-0003:** `app/api/attendance/route.js`. Its status is DB/note-driven (`computed_status` + `tb_attendance_note`), a different source of truth. It does NOT migrate onto the pure seam. See C-bis below and the Open parking lot.

### Phase C-bis - Optional baseline-call surface (attendance route)

> Not a migration. Only relevant if a "computed vs reviewed" UI ever materializes.

If `app/api/attendance/route.js` ever needs the pure scan-vs-shift baseline alongside its reviewed/persisted status, it may CALL `computeAttendanceDay()` for the baseline only. Reviewed/persisted `computed_status` stays note-driven and write-back stays in the route. Deletion-test target: **4 routes break directly** (report, performance, review, analytics); exports break only transitively (ADR-0004). NOT 5+3, and not +3 exports by import.

### Phase D - CANCELLED per ADR-0004 (premise refuted by live code)

> Blocked until: C completes AND Round 4 chose (a) or (c).
>
> UPDATE (2026-06-11): CANCELLED. Verified that lib/export-excel.js and lib/export-pdf.js consume route payloads and build NO Quick Summary row; the real quick-summaries path (lib/quick-summaries-export.js) is a multi-date punch GRID with no status. toQuickSummaryRow() does not compose with it and there is no status duplication to remove. See docs/adr/0004-phase-d-export-funnel-not-applicable.md. toQuickSummaryRow() is retained (tested) for any future single-day export surface.

1. **D1. Update `lib/quick-summaries-export.js`** to consume the canonical row.
2. **D2. Update `lib/export-excel.js`** to consume the canonical row (or the `toQuickSummaryRow` adapter if Round 4 chose (c)).
3. **D3. Update `lib/export-pdf.js`** likewise.
4. **D4. Delete export-local row builders.** Deletion test passes: deleting `computeAttendanceDay()` now also breaks all 3 exports.

### Phase E — Hand-off into Candidate 2 (route wrapper)

> Blocked until: Phase C completes for at least 2 routes.

Candidate 2 (`defineHandler({ auth, capability, parse }, fn)`) becomes cheaper because the route bodies are already smaller. Candidate 2 grilling doc opens here.

### Phase F — Hand-off into Candidate 3 (capability adapter)

> Blocked until: Candidate 2 wrapper exists.

Capability checks land inside the wrapper from Candidate 2, eliminating the `auth.is_admin` / `auth.groups` direct reads in route bodies. ADR-0001 alignment is reached when zero route bodies read role flags directly.

---

## Open parking lot (not in scope right now)

- **Candidate 4 (repository pattern half-built).** Decision deferred until after Candidates 1–3. The decision (build vs delete) gets its own grill doc.
- **Candidate 5 (UI shared seam bypassed).** Discipline-and-leverage problem; not in this thread.
- **Candidate 6 (SDK client).** User noted: mostly done. Only outstanding piece = **Windows machine → app hop-b ingest data fetch**. Cross-ref `docs/agent-context/hop-b-ingest-contract-verified-2026-06-07.md`. Revisit in a separate session.

---

## Return path

When done, save this file (overwrite) and ping the next session with:

> "Grill answers ready: `docs/agent-context/grill-candidate-1-attendance-pipeline-2026-06-10.md`"

Next agent reads the answered doc, executes Phase A, then Phase B as a single PR, then Phase C route-by-route.
