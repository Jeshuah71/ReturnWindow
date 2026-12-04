# TASK-008 — Application Architecture

Status — **Complete.** Independent review returned **PASS with conditions**
(2026-12-04); the human approved ADR-002 and the architecture with the
conditions resolved below.

## Objective

Propose a minimal, maintainable architecture for the approved ReturnWindow MVP.

## Dependencies

[TASK-007 closeout](TASK-007.md#independent-approval-and-closeout) records human
approval and a human-reported independent re-review PASS.

## Required context

[Product scope and decisions](../specifications/PRODUCT.md),
[requirements and acceptance criteria](../specifications/REQUIREMENTS.md),
and the [Constitution](../CONSTITUTION.md).

## Authorized files

- Create `engineering/tasks/TASK-008.md` and `engineering/decisions/ADR-002.md`.
- Modify `engineering/specifications/ARCHITECTURE.md` and `engineering/STATUS.md`.

## Out-of-scope changes

Product or requirements changes, dependency installation, application scaffold
or code, new MCP servers, CI or hosting provisioning, and commits.

## Acceptance criteria

- [x] Propose module boundaries, storage and migrations, domain rules, receipt
  handling, atomic backup and bounded ZIP processing, quota behavior, offline
  updates, privacy, errors, deployment and implementation sequence.
- [x] Evaluate each proposed technology and ZIP alternatives with upstream
  documentation. Record recommendations, trade-offs and approval gates.
- [x] Map every approved functional and non-functional ID to planned tests.
- [x] Human approval and independent review recorded (2026-12-04).

## Validation commands

- `node scripts/validation/validate-harness.mjs`
- `node --test scripts/validation/validate-harness.test.mjs`
- `git diff --check`
- `git status --short --untracked-files=all`
- Compare requirement row IDs with the architecture verification table and
  inspect the planned test methods against the approved acceptance criteria.

## Completion evidence

- Validator printed `Harness validation passed.` and exited 0.
- Native harness suite: `validate-harness.test.mjs` reported 13 of 13 passed.
  The complete harness suite (validation, hooks and metrics test files)
  reported 40 tests, 40 passed, 0 failed during independent review.
- Requirement ID comparison found 54 of 54 approved functional and
  non-functional IDs mapped exactly once. Read the test plan against the
  requirements, date examples and edge-case table. See the
  [verification plan](../specifications/ARCHITECTURE.md#6-requirement-verification-plan).
- `git diff --check` exited 0 with no output. The harness also checked
  whitespace in untracked files. Git status listed only the four authorized
  files, and the starting worktree was clean.
- Application-level evidence remains future work, including ZIP memory bounds,
  browser compatibility, accessibility, quota rollback and calendar imports.
  These experiments are deferred to the relevant implementation tasks.

## Independent approval and closeout

Recorded 2026-12-04.

- Independent review (Claude Code) returned **PASS with conditions** and no
  architecture blockers. Findings: NFR-11 relied on injected rather than
  bounded quota; receipt-collision and count contracts were undefined; PWA
  updates could wait indefinitely; date overflow and years below 100 were
  unresolved; PRIV-04 baseline lacked replace/deletion tests; task evidence
  cited 13 rather than 40 harness tests.
- The human approved ADR-002 and the architecture and resolved each finding.
  The resolutions are applied in [ARCHITECTURE.md](../specifications/ARCHITECTURE.md)
  and [ADR-002](../decisions/ADR-002.md).
- Browser-specific archive, storage and PWA experiments are deferred to the
  relevant implementation tasks and do not block application initialization.
- Review validation: validator `Harness validation passed.`, exit 0; complete
  harness suite 40 tests, 40 passed, 0 failed; `git diff --check` exit 0.
- Next task: TASK-009 — Application initialization.
