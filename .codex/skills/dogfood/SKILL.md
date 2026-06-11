# DOGFOOD

Purpose: give agents a repeatable way to dogfood EasyLink, meaning use the project's own skills, tools, and product flows as a real end user before claiming work is done. Catch breakage the way an operator would, not the way a unit test would.

## When to use

- After a feature, refactor, or dependency change, before declaring it done
- Before a session handoff, to confirm the repo is actually in a usable state
- When validating that project skills (graphify, ui-ux-pro-max, rtk) still serve their stated purpose
- When a bug is reported that automated checks did not catch
- Before recommending a commit on uncommitted candidate work

## Core idea

Dogfooding is using your own output as a customer would. Do not just run the test suite. Walk the real path: load the surface, trigger the action, read the result, and judge whether an operator would trust it.

## Skill dogfood loop

1. Orient: read `.graphify/GRAPH_REPORT.md` god nodes and `.graphify/branch.json` staleness before touching code.
2. Exercise each project skill against the repo, not in the abstract:
   - graphify: `graphify summary --graph .graphify/graph.json`, then `review-delta` on changed files.
   - ui-ux-pro-max: open the affected page and grade loading, empty, error, and stale states.
   - rtk: run validation commands through the preferred wrapper.
3. Use the product like an operator: real login, real navigation, real refresh, on a private LAN target not a public host.
4. Compare lived behavior against the skill's promised deliverable standard.
5. Record gaps as concrete, reproducible findings with a path and a trigger.

## Validation ladder

Start narrow, widen only as confidence grows. Do not jump straight to a full build.

1. Targeted: the unit or file you changed.
2. Typecheck: `tsc --noEmit` equivalent for the project.
3. Lint: project lint on changed scope.
4. Build: full build only after the above are green.
5. Runtime: load the live surface and click through the real flow.

## Findings standard

Every dogfood finding should carry:

- Path to the file or surface
- The exact trigger or command
- Observed vs expected behavior
- Severity and whether it blocks a handoff or commit

## Guardrails

- Read-only by default. Do not commit, do not run destructive or seed commands, and do not disturb uncommitted candidate work without explicit approval.
- Do not treat a transient API failure as a real defect or as auth expiry; retry and confirm before logging it.
- Respect private-network scope. Dogfood against LAN or approved VPN targets, never a public deploy.
- If the graph is stale, refresh or warn before trusting semantic results.

## Deliverable standard

When using this skill, agents should produce:

- A short pass or fail verdict per project skill and per exercised flow
- A list of reproducible findings with paths and triggers
- A clear statement of what was not exercised
- A go or no-go recommendation for commit or handoff
