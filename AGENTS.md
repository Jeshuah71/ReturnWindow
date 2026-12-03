# ReturnWindow — Agent Instructions

ReturnWindow is a privacy-focused app for tracking purchases, receipts, return
deadlines and warranties. These instructions are shared by all coding agents.
Binding policy lives in `engineering/CONSTITUTION.md`; read it once per session.

## 1. Orient (read only what the task needs)

1. `engineering/STATUS.md` — current phase and next task.
2. The assigned task file in `engineering/tasks/`, if one exists.
3. Only the specification sections the task references:
   - `engineering/specifications/PRODUCT.md` — what and why.
   - `engineering/specifications/REQUIREMENTS.md` — testable requirements.
   - `engineering/specifications/ARCHITECTURE.md` — approved structure.
4. Relevant records in `engineering/decisions/` and `engineering/contracts/`.
5. The latest file in `engineering/handoffs/` when resuming someone's work.

Do not scan the repository broadly. Search for specific names instead.
If a needed specification is missing or ambiguous, stop and ask.

## 2. Execute

- Work on exactly one task. Its scope lists the files you may change.
- Read a file before changing it; never overwrite unexplained user changes.
- Prefer existing scripts in `scripts/` over re-deriving steps by reasoning.
- Changes outside scope, new dependencies or architecture changes require
  human approval first (see Constitution, "Human approval boundaries").
- Do not commit, push or change global configuration unless the task says so.

## 3. Validate

- Run the checks named in the task, plus any in `scripts/validation/`.
- If no automated check exists, verify manually and say exactly what you did.
- Record real command output only. Never invent results or measurements.
- A task is done only when it meets the Constitution's definition of done.

## 4. Report

End every task with a short report:

1. Files changed.
2. Validation performed and its actual results.
3. Decisions made, and any needing human review.
4. Outstanding issues or risks.
5. Recommended next task.

Update `engineering/STATUS.md` when the phase, setup or next task changes.

## 5. Hand off

When stopping before a task is complete, write
`engineering/handoffs/YYYY-MM-DD-<task-id>.md` containing: goal, current state,
files touched, verified vs. unverified work, blockers and the exact next step.
Keep it under 40 lines; link to files instead of copying their contents.
