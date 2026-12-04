# TASK-002 — Shared Agent Skill

Status — Implemented and committed in `e08771b`. Independent re-review is unrecorded.

## Objective

Create a reusable `execute-task` skill shared by Claude Code and Codex from one canonical file.

## Dependencies

[TASK-001](TASK-001.md) (committed in `f2af77f`; independent review not recorded).

## Required context

- [Project status](../STATUS.md) and [agent instructions](../../AGENTS.md) §§ 1–5.
- [Engineering Constitution](../CONSTITUTION.md) §§ 2, 4 and 6.
- [Task template](TEMPLATE.md).

## Authorized files

- Create this task record, [the skill](../../.agents/skills/execute-task/SKILL.md) and the relative directory symlink `.claude/skills/execute-task` → `../../.agents/skills/execute-task`.
- Modify [project status](../STATUS.md).

## Out-of-scope changes

Application code, dependencies, hooks, MCP servers, subagents, internet access, global configuration and commits.

## Acceptance criteria

- [x] `SKILL.md` has YAML frontmatter with `name` and `description`, is under 50 lines and references existing policy instead of duplicating it.
- [x] The skill guides: identify task, load minimal context, verify approvals and scope, implement, validate, record evidence, report and stop.
- [x] `.claude/skills/execute-task` is a relative symlink resolving to the canonical directory.
- [x] Status reconciles with Git history and shows TASK-002 awaiting independent review.

## Validation commands

```sh
head -4 .agents/skills/execute-task/SKILL.md
wc -l .agents/skills/execute-task/SKILL.md
readlink .claude/skills/execute-task
test -f .claude/skills/execute-task/SKILL.md && echo resolves
git status --short --untracked-files=all
git diff --check
```

Resolve each relative Markdown link in the skill from its own directory, and each path it names from the repository root.

## Completion evidence

- Frontmatter: `name: execute-task` plus `description`. `SKILL.md`: 49 lines.
- `readlink` → `../../.agents/skills/execute-task`; `SKILL.md` resolves through the link.
- Links and named paths resolve. `git status` shows only authorized files plus pre-existing untracked `README.md`. `git diff --check` passed.
- Filesystem checks only prove files and links exist. Claude Code listed `execute-task` as an available skill in the authoring session; Codex discovery is unverified.

## Review findings and corrections

First independent review (2026-12-03) found five issues; all corrected in `SKILL.md`:

1. Fell back to STATUS.md to select a task → now requires an explicit human assignment; STATUS.md is context only.
2. Wrote evidence, status and handoffs unconditionally → each now requires authorization; otherwise report or ask.
3. Ran validation scripts unread → required checks kept; scripts are read first and out-of-scope side effects need approval.
4. Updated status unconditionally → only when phase, setup or next task changes and the write is authorized.
5. Review rule cited only §6.5 → independent review now required per Constitution §6 and the task; no self-review.

Metadata, targeted context loading and the canonical `.agents` file with its `.claude` symlink are unchanged.

## Review state

The first independent review and its corrections are recorded above. No
independent re-review is recorded.
