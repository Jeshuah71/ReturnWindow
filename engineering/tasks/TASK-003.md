# TASK-003 — Deterministic Validation Infrastructure

Status — Complete. Claude Code independently approved the corrections.
Committed in `e2c266a`.

## Objective

Replace repeated manual infrastructure checks with a read-only, dependency-free Node.js validator.

## Dependencies

[TASK-001](TASK-001.md) and [TASK-002](TASK-002.md) provide the task protocol and shared skill.

## Required context

- [Project status](../STATUS.md), [agent instructions](../../AGENTS.md) and [Engineering Constitution](../CONSTITUTION.md) §§ 2, 4 and 6.
- [Task template](TEMPLATE.md) and [execute-task skill](../../.agents/skills/execute-task/SKILL.md).

## Authorized files

- Create this task record, [validator](../../scripts/validation/validate-harness.mjs) and [tests](../../scripts/validation/validate-harness.test.mjs).
- Modify [project status](../STATUS.md).

## Out-of-scope changes

Dependencies, application code, hooks, MCP servers, subagents, internet access, global configuration changes and commits.

## Acceptance criteria

- [x] The validator checks required files, documented line limits, local Markdown file links, shared skill metadata, relative symlinks and staged and unstaged Git whitespace errors.
- [x] The CLI returns 0 on success and a nonzero status with actionable diagnostics on failure.
- [x] Native Node tests use isolated temporary repositories and clean up afterward. They cover valid fixtures, missing files, broken links, exceeded limits, invalid metadata, invalid symlinks and Git whitespace.

## Validation commands

```sh
node --test scripts/validation/validate-harness.test.mjs
node scripts/validation/validate-harness.mjs
git diff --check
git status --short --untracked-files=all
```

## Initial validation evidence

- Node.js v26.14.0 test run reported 7 passed and 0 failed. The repository CLI printed `Harness validation passed.`
- `git diff --check` returned 0 with no output. `git diff --no-index --check /dev/null <file>` returned 1 with no whitespace diagnostics for each of the three new files.
- Git status showed the four authorized paths and the pre-existing untracked `README.md`.
- The validator enforces the documented limits of under 40 lines for handoffs and under 50 for the shared skill. TASK-001 records template line counts without specifying separate numeric limits for the task and decision templates. Link checks verify local file targets and skip fragments.

## Independent review findings and corrections

| Finding | Correction and regression coverage |
| --- | --- |
| Root Markdown was omitted | Scan `AGENTS.md`, `CLAUDE.md` and optional `README.md`. Test a broken link in each. |
| Untracked whitespace was missed | Check Git-listed, nonignored regular files in the harness paths with a no-index diff. Test a filename with spaces, ignore and scope rules, and an absent index after validation. |
| Footnote definitions were treated as file links | Skip footnote labels in reference definitions. Test prose and a real link in a footnote. |
| Fixture Git inherited repository paths | Strip inherited Git variables, explicitly address temporary repositories for fixture commands, and limit discovery for the validator. Test with inherited repository, worktree, index, common and object directory paths. |
| Fixture Git could read user and system settings | Disable both configuration sources and strip injected Git config. Test poisoned global, system and command settings and compare decoy Git metadata and worktree state. |
| Linked images escaped complete validation | Extract both the image source and the enclosing link. Test valid and broken pairs. |
| Folded description was rejected | Accept nonempty folded and literal description blocks. Test filled and empty folded blocks. |
| External paths needed explicit behavior | Reject lexical and resolved escapes. Check containment before reading targets and never recurse through symlinks. Test direct escapes, chained symlinks, parent traversal after a symlink and an internal alias. |

## Remaining limitations

- Markdown support covers single-line inline links, linked images and reference
  definitions. It skips fenced and inline code, external URLs and fragment-only
  links. It does not validate anchors, HTML links, balanced parentheses in bare
  destinations or general Markdown syntax. Local links must resolve to files.
- Skill metadata accepts a top-level plain `name: execute-task`, inline
  descriptions and space-indented blocks using `>` or `|` with optional
  `+` or `-`. It checks required fields and nonempty content without parsing
  full YAML syntax, indentation indicators, tags or aliases.
- Untracked whitespace coverage is limited to the Markdown scan roots,
  `.gitignore` and `scripts/validation/`. Tracked checks cover Git's staged
  and unstaged changes and use repository-local Git settings. Path checks
  assume the checkout is stable during validation.

## Re-review status

Claude Code independently re-reviewed TASK-003 and returned **APPROVE**.

## Correction validation evidence

- Node.js v26.14.0 and Git 2.56.1. The native suite reported 13 passed and
  0 failed. The CLI printed `Harness validation passed.`
- `git diff --check` returned 0 with no output. Git status listed the four
  authorized files and the pre-existing untracked `README.md`.
- A read-only snapshot before validation and after each task command matched
  across 22 paths. It compared SHA-256 hashes or symlink targets for tracked and
  nonignored untracked files from `git ls-files`, plus the Git index and
  repository configuration paths from `git rev-parse --git-path`. The
  poisoned-environment test independently checked that both decoy indexes,
  configuration files and worktree state stayed unchanged.
