# TASK-004 — Hooks and Permissions

Status — Complete. Implementation and live Stop-hook acceptance are satisfied.
Committed in `e8c0a08`. The Git hook is active locally.

## Objective

Run the existing harness validator from Claude Code, Codex and Git without unnecessary context consumption.

## Dependencies

[TASK-003](TASK-003.md) provides the [harness validator](../../scripts/validation/validate-harness.mjs).
The human assigned this task with the scope below on 2026-12-03.

## Required context

- [Project status](../STATUS.md) and [Engineering Constitution](../CONSTITUTION.md) §§ 2, 5 and 6.
- Official Claude Code and Codex hook documentation (read-only), and the installed CLIs.

## Authorized files

- Create this task record, [ADR-001](../decisions/ADR-001.md), `.claude/settings.json`,
  `.codex/hooks.json`, [Stop hook](../../scripts/hooks/validate-on-stop.mjs),
  `scripts/hooks/pre-commit` and [hook tests](../../scripts/hooks/hooks.test.mjs).
- Modify [project status](../STATUS.md).

## Out-of-scope changes

Application code, dependencies, global configuration, Git configuration or hook
activation, MCP servers, subagents, commits and unrelated modifications.

## Acceptance criteria

- [x] Claude Code and Codex run one shared, advisory Stop hook that reuses the validator.
- [x] The Stop hook validates statelessly on every stop (no persistent cache), honors
  `stop_hook_active`, guards against nested runs, never blocks or continues a turn and
  prints nothing on success. Revised by the human decision below.
- [x] The pre-commit hook validates the staged snapshot, independent of unstaged changes,
  and blocks invalid commits.
- [x] Existing permission restrictions are unchanged; no allow rules are added.
- [x] ADR-001 records design, activation, limitations and rollback.
- [x] Native Node tests cover success, failure, malformed input, Git environment
  isolation and recursion prevention in temporary fixtures.
- [x] Live Claude Code and Codex sessions discover and automatically run the Stop hook.
  The Codex advisory does not trigger a correction loop.

## Validation commands

```sh
node --test scripts/hooks/hooks.test.mjs scripts/validation/validate-harness.test.mjs
node scripts/validation/validate-harness.mjs
printf '{"hook_event_name":"Stop","stop_hook_active":false}' | node scripts/hooks/validate-on-stop.mjs stop
scripts/hooks/pre-commit
git diff --check
git status --short --untracked-files=all
```

## Completion evidence

Recorded 2026-12-03 with Node.js v26.14.0, Git 2.56.1, Claude Code 2.1.331 and
Codex CLI 0.173.0 (`codex features list`: `hooks stable true`).

- Combined native suite: 24 tests, 24 passed, 0 failed (11 hook, 13 validator).
- `validate-harness.mjs` printed `Harness validation passed.` and exited 0.
- Stop hook on this repository with simulated stdin: exit 0, no output, twice.
- `scripts/hooks/pre-commit` run directly: exit 0, no output.
- Both configuration files parse as JSON. `git diff --check` exited 0 with no
  output; `git diff --no-index --check /dev/null <file>` returned 1 with no
  diagnostics for each new file. `git config --get core.hooksPath` is unset.
- Git status lists the eight authorized paths and the pre-existing `README.md`.

Initial test types:

- Simulated: Stop hooks run as subprocesses with synthetic stdin. No Claude Code
  or Codex runtime executed them.
- Runtime (Git): real `git commit` in temporary repositories, with the hook enabled
  only by a per-command `-c core.hooksPath` option. This covers staged versus
  unstaged content, the temporary index of path commits and whitespace.
- Live agent runtime verification was pending during this pass. See final acceptance
  below.


## Review corrections (2026-12-03)

The independent review returned **REJECT**. Findings and corrections:

1. Snapshot used raw `ls-files --stage`, so intent-to-add files appeared in it.
   Now built with `git write-tree` on a copy of the active index.
2. Pre-commit imported the worktree validator. It now runs the staged
   validator as a child process from the snapshot; a missing one blocks the commit.
3. The pre-commit wrapper and Codex launcher discovered the repository with the
   caller's `GIT_*` variables. The wrapper now uses its own path; Codex uses
   `env -i`. `GIT_INDEX_FILE` is honored only inside this repository's Git directory.
4. Poisoned environments were tested only through internal functions. Tests now run
   the exact configured launcher commands and `scripts/hooks/pre-commit`.
5. and 6. The fingerprint missed ignored Markdown, and the cache in a predictable shared
   directory was unsafe. The cache and fingerprint are removed; Stop validates every run.
7. Unused cache state (`passed`) is removed with the cache.

Evidence (Node.js v26.14.0, Git 2.56.1):

- Combined native suite: 27 tests, 27 passed, 0 failed (14 hook, 13 validator).
- New regressions: intent-to-add exclusion, unstaged validator weakening, missing
  staged validator, poisoned launchers (Claude, Codex, pre-commit), foreign index,
  ignored Markdown and no persistent state under an isolated `TMPDIR`.
- Mutation check in a scratch copy: restoring the old launchers failed both poisoned
  launcher tests; removing `write-tree`/`read-tree` failed the intent-to-add test.
- `validate-harness.mjs`: `Harness validation passed.`, exit 0. Stop hook (direct,
  twice) and Codex launcher via `sh -c`: exit 0, no output. `scripts/hooks/pre-commit`:
  exit 0, no output. `git diff --check`: exit 0. `core.hooksPath` unset.

At this review stage, live agent runtime verification remained pending.

## Human decision (2026-12-03)

The human approved removing persistent caching in favor of stateless Stop-hook
validation, based on the measured 108 ms validation time. Repeated advisory messages
and the documented split-index limitation are accepted for the current scope. The
acceptance criteria above were revised accordingly. Full ADR approval and runtime
verification are recorded below.

## Re-review correction (2026-12-03)

The re-review returned **REJECT**: the staged validator could resolve outside the
snapshot through a symlinked parent directory (only the final component was checked).
With human approval to modify `scripts/hooks/validate-on-stop.mjs` (`runValidator`
only), the validator path is now checked before execution: every component must not
be a symbolic link, parents must be directories, the validator a regular file, and its
canonical path must equal the checked path inside the canonical root. Any missing,
invalid or escaping path fails closed. `scripts/hooks/pre-commit` needed no change.

Evidence (Node.js v26.14.0, Git 2.56.1):

- Combined native suite: 28 tests, 28 passed, 0 failed (15 hook, 13 validator).
- New regression stages `scripts`, `scripts/validation` and the validator as symbolic
  links to external code that writes a marker: each blocks with exit 1, the marker is
  never written and the isolated `TMPDIR` is empty afterwards.
- Mutation check in a scratch copy with the previous hook: the new test failed
  (pre-commit exited 0, external code ran).
- `validate-harness.mjs`: passed, exit 0. Stop hook and `scripts/hooks/pre-commit`:
  exit 0, no output. `git diff --check`: exit 0. `core.hooksPath` unset.
- Residual: a check-then-execute window remains; the snapshot is a private temporary
  directory created by the hook.

## Final acceptance (2026-12-03)

- The human approved [ADR-001](../decisions/ADR-001.md), including its documented
  limitations.
- Independent review found no remaining blocking code defects. Its sole remaining
  acceptance blocker was live runtime verification. All 28 automated tests passed
  during that review.
- Claude Code discovered the Stop hook and executed `validate-on-stop.mjs` with
  exit status 0 in 176 ms.
- Codex showed `Stop 1/1 active hooks`. In a disposable repository, a live Codex
  response automatically displayed `Harness validation failed (advisory)` for
  `AGENTS.md:56` and `missing-runtime-test.md`. Codex completed the response
  without a correction loop.
- Git pre-commit behavior was exercised in temporary repositories.
- Human-provided terminal evidence in [TASK-005](TASK-005.md) records local
  activation with `core.hooksPath=scripts/hooks`. [TASK-006](TASK-006.md)
  verified the setting in the repository-local Git configuration.
- Documentation closeout ran `node scripts/validation/validate-harness.mjs`
  (`Harness validation passed.`, exit 0) and `git diff --check` (exit 0).
- Next task is TASK-005.
