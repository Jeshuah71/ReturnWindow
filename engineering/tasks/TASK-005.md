# TASK-005 — Token Usage Measurement

Status — Complete. Independent re-review passed and the human approved closure.

## Objective

Establish lightweight, reproducible token usage measurement for Claude Code and Codex.

## Dependencies

[TASK-004](TASK-004.md) and the existing harness. The human authorized the five
paths below and read-only access to official documentation.

## Required context

- [Project status](../STATUS.md) and [Engineering Constitution](../CONSTITUTION.md) §§ 2, 4, 5 and 6.
- Installed CLI version and help output, plus the sources in the [metrics guide](../metrics/README.md).

## Authorized files

- This task record and [project status](../STATUS.md).
- [Metrics guide](../metrics/README.md), [collector](../../scripts/metrics/collect-usage.mjs)
  and [synthetic tests](../../scripts/metrics/collect-usage.test.mjs).

## Out-of-scope changes

Application code, databases, dashboards, dependencies, background collection,
hooks, MCP servers, subagents, configuration changes, commits and unrelated files.

## Acceptance criteria

- [x] Read one explicitly selected local file and emit only a normalized summary.
- [x] Preserve source semantics, handle duplicate and cumulative records, and use null for unavailable fields.
- [x] Document supported formats, manual collection and workflow comparison.
- [x] Validate supported formats and failure cases with synthetic input.
- [x] Obtain independent re-review.

## Validation commands

```sh
node --test scripts/metrics/collect-usage.test.mjs scripts/validation/validate-harness.test.mjs scripts/hooks/hooks.test.mjs
node scripts/validation/validate-harness.mjs
git diff --check
git status --short --untracked-files=all
```

## Completion evidence

- The human supplied terminal evidence that TASK-004 was committed as
  `e8c0a08` and that local `core.hooksPath` was set to `scripts/hooks`.
  Read-only checks also returned `e8c0a08 feat(harness): integrate verified lifecycle hooks`
  and `scripts/hooks` from the local Git config.
- Installed versions: Node.js v26.14.0, Claude Code 2.1.331 and Codex CLI 0.173.0.
  CLI help and official schemas informed the supported formats. Runtime parsing
  was verified with synthetic records only.
- Combined native suite: 36 passed, 0 failed (8 metrics, 13 validator, 15 hook).
- Harness validator printed `Harness validation passed.` and exited 0.
- Git whitespace checks emitted no diagnostics. Git status showed the five
  authorized paths and the pre-existing untracked root `README.md`.

## Independent review corrections

- Codex rollout rejects decreasing cumulative counters, including
  `total_tokens`, across distinct snapshots. Exact replays remain ignored.
- The summary adds `outcome` from explicit Claude result status and Codex
  exec terminal turn events. Failed Codex exec turns have null usage counters.
  Unknown outcomes, including the session-wide rollout outcome, are null.
- Model labels accept a bounded bracket suffix such as
  `claude-opus-5-5[1m]`. Other metadata keeps its existing validation.
- The metrics guide documents the unverified availability and semantics of
  optional Claude thinking counters and Codex cache-write counters.

### Re-review validation evidence

- Combined native suite: 40 passed, 0 failed (12 metrics, 13 validator,
  15 hook). New coverage includes counter decreases across omitted values,
  explicit failure and unknown outcomes, and safe bracketed model labels.
- The harness printed `Harness validation passed.` and exited 0.
- `git diff --check` exited 0 with no diagnostics. Separate
  `git diff --no-index --check` checks for the two untracked metrics scripts
  returned 1 for differences from an empty file and emitted no diagnostics.
- Git status listed the five authorized paths and the pre-existing untracked
  root `README.md`.

### Independent re-review and human approval

- Claude Code independently re-reviewed TASK-005 and returned **PASS** with
  no blocking defects. The review confirmed 40 tests passed with zero failures,
  harness validation and `git diff --check` passed, and changes were within the
  authorized scope. It found no privacy or provider-specific token accounting
  regressions.
- The human accepted the documented minor risk that replayed cumulative
  snapshots with new timestamps may be rejected as decreases.
- Next task — TASK-006 — Final Harness Verification.
