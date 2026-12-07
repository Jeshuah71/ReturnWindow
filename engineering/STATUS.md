# Project Status

Last updated: 2026-12-07 (TASK-015)

## Phase

Complete for public portfolio demonstration. ReturnWindow is a non-commercial application and engineering case study. [Live demo](https://returnwindow.netlify.app/)

## Verified setup

- Git repository on `main` with six foundation commits from `57a9f9e`
  (TASK-000) through `bb4afc8` (TASK-005).
- `AGENTS.md`, `CLAUDE.md` (imports `AGENTS.md`) and
  `engineering/CONSTITUTION.md` populated.
- `.gitignore` populated for a future React/TypeScript/Vite/Node app on macOS.
- Task, handoff and architecture decision templates are in place.
- Shared `execute-task` skill at `.agents/skills/execute-task/SKILL.md`,
  linked from `.claude/skills/execute-task` (TASK-002).
- GitHub Actions CI and Netlify build settings are prepared in the repository.
  Remote CI and hosting have yet to be verified.
- Local harness validator and native Node.js tests are available under
  `scripts/validation/` (TASK-003).
- Advisory Stop hooks for Claude Code (`.claude/settings.json`) and Codex
  (`.codex/hooks.json`) and the Git pre-commit hook share
  `scripts/hooks/validate-on-stop.mjs` ([ADR-001](decisions/ADR-001.md), TASK-004).
- Git pre-commit hook active locally: `core.hooksPath=scripts/hooks` (verified TASK-006).
- Token usage collector and [metrics guide](metrics/README.md) (TASK-005);
  [engineering baseline](metrics/BASELINE.md) (TASK-006, token values pending).
- Root [README](../README.md) documents setup, tasks, hooks and metrics.

## Review state

- TASK-000 is the legacy bootstrap at `57a9f9e` with no task record.
- TASK-001 is implemented and committed in `f2af77f`. No independent review is recorded.
- TASK-002 is implemented and committed in `e08771b`. The first independent
  review found five issues that were corrected. No independent re-review is recorded.
- TASK-003 is complete and committed in `e2c266a`. Claude Code independently
  re-reviewed the corrections and returned **APPROVE**.
- TASK-004 is complete. Independent review found no remaining blocking code
  defects and all 28 automated tests passed. Live Stop-hook execution was verified
  in Claude Code and Codex. The human approved ADR-001, including its limitations.
  Human-provided terminal evidence records commit `e8c0a08` and local Git hook
  activation through `core.hooksPath=scripts/hooks`.
- TASK-005 is complete. Claude Code returned **PASS** on independent re-review
  with no blocking defects. The human accepted the minor risk that replayed
  cumulative snapshots with new timestamps may be rejected as decreases. See the
  [task record](tasks/TASK-005.md) and [metrics guide](metrics/README.md).
- TASK-006 is complete. Independent review returned **PASS** with no acceptance
  blockers. See the [closeout evidence](tasks/TASK-006.md#independent-approval-and-closeout).
- TASK-007: the human approved product decisions OD-01 to OD-30 on 2026-12-03
  and OD-31 to OD-32 on 2026-12-04; they are applied in [PRODUCT.md](specifications/PRODUCT.md) and
  [REQUIREMENTS.md](specifications/REQUIREMENTS.md). Independent review findings
  R-01 to R-11 and the two remaining specification
  conflicts (future-date scope, imported calendar events) are corrected. The human
  reported a focused independent re-review result of **PASS**; the product
  specifications are approved. See the
  [closeout evidence](tasks/TASK-007.md#independent-approval-and-closeout).
- TASK-008 is complete. Independent review returned **PASS with conditions**
  and no architecture blockers; complete harness suite 40/40 passed. The human
  approved [ADR-002](decisions/ADR-002.md) and the
  [architecture](specifications/ARCHITECTURE.md) on 2026-12-04 and resolved the
  conditions. Browser experiments are deferred to implementation tasks. See the
  [closeout evidence](tasks/TASK-008.md#independent-approval-and-closeout).
- [TASK-009](tasks/TASK-009.md) implements the local purchase dashboard, CRUD,
  return and warranty tracking, search and filters. Independent review passed
  with no blocking defects. The human reported 30 passing unit tests, 4 passing
  browser tests, 40 passing harness tests, a passing type check, and a successful
  production build. Full cross-browser and accessibility verification remain
  open. See the [closeout evidence](tasks/TASK-009.md#independent-approval-and-closeout).
- [TASK-010](tasks/TASK-010.md) implements receipt attach, preview, download and
  removal. The human approved OD-33 ([ADR-003](decisions/ADR-003.md)): PDFs are
  opaque, download-only attachments with bounded signature checks. Final
  independent review (Claude Code, 2026-12-04) returned **APPROVE** with no
  blocking defects. Validation passed: 44 unit and 9 Chromium browser tests,
  type check, build, harness validator, complete harness suite 40/40 and
  `git diff --check`. Not committed. Real bounded
  quota (NFR-11), Safari, Firefox and Edge, real-device camera capture, CSP and
  the accessibility audit remain unverified. See the
  [closeout evidence](tasks/TASK-010.md#independent-approval-and-closeout).
- [TASK-011](tasks/TASK-011.md) implements individual and bulk iCalendar
  downloads. Validation passed with 49 unit tests, 11 Chromium browser tests,
  40 harness tests, the harness validator, type checking and production build.
  Independent review (Claude Code, 2026-12-04) returned **PASS** with no
  blocking defects; reviewer reruns of all checks passed. CAL-05 imports in
  Apple Calendar and Google Calendar remain pending manual verification. See the
  [review record](tasks/TASK-011.md#independent-review).

- [TASK-012](tasks/TASK-012.md) implements versioned backup, atomic merge and
  replace, and backup reminders. Independent review (Claude Code, 2026-12-05)
  returned **PASS** with no blocking defects; reviewer reruns passed (49 unit,
  20 Chromium, 40 harness tests, type check, build). Safari, Firefox and Edge,
  assistive technology and numeric peak memory remain unverified. See the
  [review record](tasks/TASK-012.md#independent-review).

- [TASK-013](tasks/TASK-013.md) adds install metadata, offline shell caching,
  coordinated updates, storage disclosure and production CSP. Validation passed
  with 49 unit, 22 Chromium and 40 harness tests, type checking and production
  build. Independent review (Claude Code, 2026-12-05) returned **PASS** with no
  blocking defects; reviewer reruns passed. Native installation, other browsers,
  the no-Web-Locks fallback, persistence grants, eviction, device reboot and
  deployed HTTP CSP remain unverified. See the
  [review record](tasks/TASK-013.md#independent-review).
- [TASK-014](tasks/TASK-014.md) refines navigation, overview metrics, layouts and
  disclosures. Independent review (Claude Code, 2026-12-05) returned **PASS** with
  no release-blocking defects; reviewer reruns passed (49 unit, 25 Chromium and
  40 harness tests, type check, build) and the screenshot, performance and
  contrast evidence reproduced. Accessibility audit, stable browsers, native
  install, persistence and eviction, deployed CSP, CAL-05 and peak memory remain
  pending manual verification. See the
  [review record](tasks/TASK-014.md#independent-review).

- [TASK-015](tasks/TASK-015.md) prepares the first release and records local
  desktop and mobile production verification using Playwright Chromium.
  Final independent release review (Claude Code, 2026-12-07) returned **PASS**
  for local deployment readiness with no blockers; reviewer reruns passed (49 unit,
  25 Chromium and 40 harness tests, type check, build). See the
  [review record](tasks/TASK-015.md#independent-release-review). The favicon
  and Playwright MCP follow-up review also returned **PASS**, on the condition
  that the generated `.playwright-mcp/` output is excluded. It is now
  ignored. See the
  [follow-up record](tasks/TASK-015.md#independent-follow-up-review-favicon-and-playwright-mcp-evidence).
- On 2026-12-07, live HTTPS and cache header checks and isolated Chromium
  workflows passed on `https://returnwindow.netlify.app/`, including
  offline reload, receipts, calendar exports and backup restoration.
  Netlify's injected HUD produced four startup CSP errors and failed to
  load offline. App workflows continued and no cross-origin requests were
  observed. The owner accepted the HUD as a portfolio hosting limitation
  with strict CSP in force. See the
  [live verification evidence](tasks/TASK-015.md#live-production-verification).

## Not yet implemented

- Baseline token measurements (pending human-run benchmark captures).

## Remaining verification

The deployed revision, CI result, Netlify build settings, hosted two-tab
update, preview origin, cross-browser behavior, accessibility, installation,
storage and CAL-05 remain open. Commercial production readiness and
compliance are outside the portfolio closeout. [Release checklist](RELEASE.md)

Run the current application locally with `npm ci` and `npm run dev`.
