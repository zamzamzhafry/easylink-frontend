<!-- enowx:start -->
When the environment variable ENOWX_SESSION is set, you are running inside an enowX session, which the user watches from the enowX app. "$ENOWX_BIN" guide prints your guide with this project's current rules: run it before anything else, and again if your context was compacted or you resumed. Otherwise ignore this block. enowX keeps it here: turn it off with enowx-app project settings --guide-block off.
<!-- enowx:end -->

# EasyLink Agent Guide

Read these first:

1. `docs/README.md`
2. `docs/agent-restrictions.md`
3. `docs/agent-context/current-project-context.md`
4. `docs/agent-context/session-handoff-2026-05-12-network-vm-landing.md`
5. `docs/agent-context/session-handoff-2026-06-01-auth-model-and-login-fix.md`

## Local Skill

- `UI UX PRO MAX`
  - Path: `.codex/skills/ui-ux-pro-max/SKILL.md`
  - Use for landing pages, dashboards, empty states, skeleton/loading patterns, error treatment, and app-directory style navigation surfaces.

## Repo-Specific Defaults

- Network scope for deployed app surfaces is private-only: LAN plus approved VPN ranges.
- Prefer event-driven refresh and manual refresh fallback over interval polling.
- Do not treat transient API failure as auth expiry; redirect to login only on confirmed auth failure.
- Expensive page reads should not fan out blindly on every mount; prefer composed reads, cache, and invalidation.
- If touching server landing page assets, keep repo source of truth in `ops/landing-page/`.

## graphify

This project has a graphify knowledge graph at .graphify/.

Rules:
- Before answering architecture or codebase questions, read .graphify/GRAPH_REPORT.md for god nodes and community structure
- If .graphify/wiki/index.md exists, navigate it instead of reading raw files
- In Codex, the reliable explicit skill invocation is `$graphify ...`; do not rely on `/graphify ...`
- `$graphify ...` is a Codex skill trigger, not a Bash subcommand like `graphify .`
- A successful TypeScript-backed Codex build should leave `.graphify/.graphify_runtime.json` with `runtime: typescript`
- If .graphify/graph.json is missing but graphify-out/graph.json exists, run `graphify migrate-state --dry-run` first; if tracked legacy artifacts are reported, ask before using the recommended `git mv -f graphify-out .graphify` and commit message
- If .graphify/needs_update exists or .graphify/branch.json has stale=true, warn before relying on semantic results and run the graphify skill with --update when appropriate
- If the user asks to build, update, query, path, or explain the graph, use the installed `graphify` skill instead of ad-hoc file traversal
- Before deep graph traversal, prefer `graphify summary --graph .graphify/graph.json` for compact first-hop orientation
- For review impact on changed files, use `graphify review-delta --graph .graphify/graph.json` instead of generic traversal
- After modifying code files in this session, run `npx graphify hook-rebuild` to keep the graph current
