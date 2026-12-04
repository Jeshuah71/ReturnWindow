# TASK-001 — Task Execution Protocol

Status — Implemented and committed in `f2af77f`. Independent review is unrecorded.

## Objective

Establish reusable task, handoff and architecture decision records that reduce context needed across Claude Code and Codex sessions.

## Dependencies

None.

## Required context

- [Project status](../STATUS.md) and [agent instructions](../../AGENTS.md).
- [Engineering Constitution](../CONSTITUTION.md), especially §§ 2, 4 and 6.

## Authorized files

- Create [task template](TEMPLATE.md), this task record, [handoff template](../handoffs/TEMPLATE.md) and [decision template](../decisions/TEMPLATE.md).
- Modify [project status](../STATUS.md).

## Out-of-scope changes

Application code, dependencies, MCP servers, subagents, external access, commits and unrelated changes.

## Acceptance criteria

- [x] Each template includes the fields requested for its record and fits its line limit.
- [x] The handoff template points to existing records for detail. The templates defer to repository policy and make no claim of automated enforcement.
- [x] This record uses the task template, and project status shows TASK-001 awaiting independent review.

## Validation commands

```sh
wc -l engineering/{tasks,handoffs,decisions}/TEMPLATE.md
git status --short --untracked-files=all
git diff --check
```

From the repository root, resolve each relative Markdown link in the five files. Compare the template fields and task scope with the assignment, [agent instructions](../../AGENTS.md) and [constitution](../CONSTITUTION.md).

## Completion evidence

- Template line counts (task, handoff, decision): 34, 21 and 23. All 10 relative links resolve.
- Manual review confirmed the requested fields and consistency with the repository instructions. `git diff --check` passed, and the status comparison showed exactly five task changes. The untracked `README.md` predates this task.
- No independent review is recorded.
