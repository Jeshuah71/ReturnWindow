---
name: execute-task
description: Execute one assigned ReturnWindow engineering task end to end — load minimal context, confirm approvals and scope, make only authorized changes, validate, record evidence, report and stop. Use when asked to run, implement or complete a TASK-### record.
---

# Execute Task

Policy lives in [AGENTS.md](../../../AGENTS.md) and the
[Constitution](../../../engineering/CONSTITUTION.md). This skill sequences
those rules; it does not replace them. If they conflict, they win.

## 1. Identify the task

- Execute only a task the human explicitly assigned. `engineering/STATUS.md`
  is context, not authorization; if no task was assigned, ask.
- Read `engineering/tasks/<TASK-ID>.md`; create it from
  `engineering/tasks/TEMPLATE.md` only if authorized.

## 2. Load minimal context

- Follow AGENTS.md §1: status, task, then only the referenced sections.
- Read the latest `engineering/handoffs/` file only when resuming; never scan broadly.

## 3. Verify approvals and scope

- Confirm dependencies and recorded approvals (Constitution §2, `engineering/decisions/`).
- List authorized files, including evidence, status and handoff writes. Note
  `git status --short` output so you do not overwrite or claim prior changes.
- Stop and ask if scope, specifications or approvals are missing or unclear.

## 4. Implement

- Change only authorized files. Read each file before editing it.

## 5. Validate and record evidence

- Run every required check (task commands, `scripts/validation/`). Read each
  script first; stop and ask before running one with out-of-scope side effects.
- Check scope with `git status --short --untracked-files=all` and `git diff --check`.
- If authorized, record actual output in "Completion evidence"; otherwise
  report it. Never invent results; state what was verified and what was not.

## 6. Report and stop

- If authorized, update `STATUS.md` when phase, setup or next task changes.
- Require independent review per Constitution §6 and the task; never self-review.
  Mark the task awaiting it unless a review is recorded.
- Give the AGENTS.md §4 report. If incomplete, write a §5 handoff only if authorized,
  else ask. Do not commit or start another task unless instructed.
