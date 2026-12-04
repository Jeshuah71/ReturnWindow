# TASK-006 — Final Harness Verification

Status — Complete. Independent review returned **PASS** with no acceptance blockers.

## Objective

Establish a verified engineering baseline before application development.

## Dependencies

[TASK-005](TASK-005.md) and the existing harness. The human assigned this task
with the scope below on 2026-12-03.

## Required context

- [Project status](../STATUS.md) and [Engineering Constitution](../CONSTITUTION.md) §§ 2, 4 and 6.
- Task records TASK-001 to TASK-005, [ADR-001](../decisions/ADR-001.md) and the
  [metrics guide](../metrics/README.md).

## Authorized files

- Create this task record and [baseline metrics](../metrics/BASELINE.md).
- Modify [project status](../STATUS.md) and the root [README](../../README.md).

## Out-of-scope changes

Application code, dependencies, new scripts, skills, hooks, MCP servers,
subagents, configuration changes, redesign of existing infrastructure and commits.

## Acceptance criteria

- [x] Git history, task records, tests, validator, skill integrity, Git hook
  activation, live hook evidence and record protocols are verified.
- [x] Supported token usage collection commands are identified.
- [x] README documents setup, task assignment, the skill, validation, hooks,
  token collection and known limitations.
- [x] BASELINE.md records verified metrics and comparison methodology; token
  measurements without real records are marked pending.
- [x] Independent review.

## Validation commands

```sh
git log --oneline
node --test scripts/metrics/collect-usage.test.mjs scripts/validation/validate-harness.test.mjs scripts/hooks/hooks.test.mjs
node scripts/validation/validate-harness.mjs
printf '{"hook_event_name":"Stop","stop_hook_active":false}' | node scripts/hooks/validate-on-stop.mjs stop
scripts/hooks/pre-commit
git config --show-origin --get core.hooksPath
readlink .claude/skills/execute-task
shasum -a 256 .agents/skills/execute-task/SKILL.md .claude/skills/execute-task/SKILL.md
node scripts/metrics/collect-usage.mjs --help
git diff --check
git status --short --untracked-files=all
```

## Completion evidence

Recorded 2026-12-03 with Node.js v26.14.0, Git 2.56.1, Claude Code 2.1.331 and
Codex CLI 0.173.0.

- History: six foundation commits on `main`. TASK-000 is the legacy bootstrap
  commit `57a9f9e` and has no task record. The commits from `f2af77f` (TASK-001)
  through `bb4afc8` (TASK-005) match their recorded scopes.
- TASK-003 through TASK-005 have recorded independent review and completion
  evidence. TASK-001 has no recorded independent review. TASK-002 records the
  initial review and corrections, with no independent re-review recorded.
- Native suite: 40 tests, 40 passed, 0 failed (12 metrics, 13 validator, 15 hook).
- Validator: `Harness validation passed.`, exit 0. Stop hook with simulated
  stdin and `scripts/hooks/pre-commit`: exit 0, no output.
- Skill: `.claude/skills/execute-task` links to `../../.agents/skills/execute-task`;
  both paths give SHA-256 `7b0955fb…ded9b0`; no diff against HEAD.
- Git hooks: `core.hooksPath` is `scripts/hooks`, from `.git/config` (local).
- Live hook evidence: reviewed in [TASK-004](TASK-004.md#final-acceptance-2026-12-03)
  and [ADR-001](../decisions/ADR-001.md#runtime-verification); not re-run here.
- Protocols: task, handoff and decision templates exist and match AGENTS.md
  §§ 4–5. Five task records and ADR-001 follow them. No handoff has been written.
- Collector `--help` lists sources `claude-result`, `codex-exec` and `codex-rollout`.
- After the documentation changes: validator passed, `git diff --check` exited 0.

## Independent approval and closeout

- The human reported an independent review result of **PASS** with no acceptance
  blockers. Review evidence records 40 tests passed in 5.23 seconds as reported by
  `node --test`, harness validation passed, both direct hooks exited 0, the shared
  skill checksums matched, and repository-local `core.hooksPath=scripts/hooks`
  was active.
- Closeout checks: `node scripts/validation/validate-harness.mjs` printed
  `Harness validation passed.` and exited 0. `git diff --check` exited 0 with
  no output.

## Outstanding items

- All Constitution rules remain **[Policy]**; no amendment names the hooks.
- Specifications are empty. CI, formatting, linting and type checks do not exist.
- Interactive Claude Code session transcripts are not a supported collector
  format. Baseline token measurements are pending.
