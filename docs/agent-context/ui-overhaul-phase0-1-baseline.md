# UI overhaul Phase 0/1 checkpoint

## Branch and scope

- Branch: `improvement/easylink-ui-overhaul`, base `df1b71e`.
- Phase 1 checkpoint: `9c01a13`.
- Phase 2 checkpoint is included in this worktree.
- Dedicated branch only; no auth/schema/attendance-rule changes.
- Product decisions/acceptance: `C:/Users/TECH NEWB/.opencode/plan/easylink-ui-overhaul.md`.
- Current slice: Phase 0 baseline + Phase 1 visual/theme foundations.

## Phase 0 baseline

- Baseline login screenshot:
  `C:/Users/TECH NEWB/AppData/Local/Temp/opencode/ui-overhaul-login-baseline.png`.
- Existing login is a centered dark card, ink/cyan backdrop, fingerprint mark,
  DM Sans / DM Mono. Good hierarchy/forms, but the high-contrast cyan + dark-only
  baseline doesn't yet express the agreed calm two-theme system.
- Authenticated screenshot requires fixtures; use `npm run test:ui:smoke` tests.
- `app/globals.css` previously defined dark root and scattered light overrides.
  Many pages retain hardcoded `text-white/bg-slate-*`; migrate incrementally.
- Root used `next/font/google` DM Sans/DM Mono; build output showed bundled
  local assets. This slice removes font API imports for system stacks.
- Shared utilities: semantic HSL tokens, Button, DataTable, versioned
  `usePersistedPreference`; attendance has responsive table/cards.
- Reduced-motion rules existed; status/motion tokens are added. Chart, skeleton,
  and Help refinements remain in later phases.

## Phase 1 implementation in this branch

- Complete semantic light/dark palette: warm neutral surfaces, calm ink text, teal
  as primary/action accent, and semantic success/warning/danger/info.
- System/light/dark selector in sidebar with Indonesian/English labels; the
  selected choice is accessible. Pairwise theme button removed.
- First visit follows `prefers-color-scheme`; manual choice uses validated,
  versioned `easylink:v2:theme-preference`.
- Existing `easylink_theme=light|dark` migrates. Invalid versioned values self-heal
  to `system`; OS changes do not override manual selection.
- Inline early bootstrap sets theme and native color scheme before hydration.
  `suppressHydrationWarning` covers the intentional root attribute change.
- `DM_Sans` / `DM_Mono` remote font imports removed. Uses system sans/mono stacks.
- Added type hooks for page/section/body/caption/metric and tabular numerals; the
  app-wide migration is not complete.
- Auth/sidebar surfaces now use shared tokens. No page-wide color rewrite was done.

## Verification

- `npm test`: 101 pass.
- Targeted preference suite: 5 pass (system, OS changes, manual persistence, old-key
  migration, invalid storage self-heal).
- Production-local browser coverage: **70 pass** at 390/768/1024/1440 for
  all-page/theme/visibility, outages, routes, tabs and exports. Reduced-motion
  included where specified. The separate SQLite login/CDP scenario remains
  intermittent under combined load and is not included in this count.
- Theme regressions: 5 pass for system, OS changes, manual persistence, old-key
  migration and invalid storage self-heal; included in the 70 count.
- `npm run build` and standalone `npm run typecheck`: pass after Phase 1 changes.
- `npm run lint`: 0 errors; one prior spread-dependency warning in
  `hooks/use-paginated-resource.js`.
- Production preview port 3010 used for passing consolidated run; enowX Browser
  host mapping was unavailable, so Playwright supplied screenshots/layout data.
- Evidence/screenshots: temp `C:/Users/TECH NEWB/AppData/Local/Temp/opencode/`.

## Current gaps / next steps

1. Phase 1 foundations validated locally; keep the existing pagination lint warning.
2. Compare login screenshot in light/dark/system at 390/768/1024/1440; keep evidence.
3. Audit contrast/focus and residual inline light overrides. Migrate Attendance,
   Dashboard, Reports and Schedule to semantic tokens.
4. Add selector keyboard/system-change and FOUC snapshot guards. Runtime state,
   migration, media changes and reduced-motion behavior are already covered.
5. Continue Phase 2 Help modal, tutorial, and skeleton primitives when foundations
   settle.
6. Design concise, Indonesian-first opt-in guidance; examples never write data.

## Phase 2 checkpoint

- Global Help entry is rendered in authenticated sidebar navigation, with compact
  Indonesian-first page context and a local-only interactive example filter.
- Guided spotlight is opt-in. It dims only areas around the current target,
  provides step/back/next/skip/finish, supports Escape, restores the Help trigger,
  and only persists completion on successful finish.
- Tours continue inside the Help dialog context; the dialog remains behind the
  spotlight so accessibility tree and modal semantics stay coherent.
- Shared `ModalShell` now exposes dialog semantics, Escape, focus trap/restore,
  scroll lock and optional explicit return-focus target.
- Shared token-aware `Skeleton` and composed `PageSkeleton` added. Initial auth
  loading now uses the shared page skeleton. Reduced-motion turns shimmer into
  a static placeholder.
- Help/tour/skeleton tests: 3 pass. All-page + theme/reduced-motion browser smoke:
  73 pass. Full unit suite remains 101 pass. Build/typecheck pass after Phase 2.
  Lint has zero errors and one existing pagination dependency-spread warning.
- Known gap: Help trigger currently follows sidebar placement; compact mobile has
  the drawer. Phase 2.1 should decide if a persistent header Help affordance is
  needed on every page, without adding fixed visual clutter.

Current CSS warnings: legacy light selector groups still mention the removed theme
button; harmless but clean in the next focused pass. Check selector legibility when
the sidebar is collapsed.

## User-approved visual requirements

- Elegant, calm; both themes are first-class.
- System default plus selector `Ikuti sistem · Terang · Gelap`; manual persists.
- No demo mode.
- Persistent Help entry with concise page-specific Indonesian instructions.
- Optional focus spotlight tutorial, dim non-target UI, Back/Next/Skip/Done,
  accessible focus/Escape/keyboard/touch, reduced-motion support.
- Skeleton mirrors layout; preserve last good data on refresh and label stale/errors.
- Chart/bar motion communicates first appearance or real value change, not decoration.
- Plan and UI requirements: see linked plan above.
