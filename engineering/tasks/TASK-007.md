# TASK-007 — Product Specification

Status — Product decisions OD-01 to OD-30 approved by the human and applied
2026-12-03; OD-31 and OD-32 approved and applied 2026-12-04. Independent review findings corrected. Focused
independent re-review returned **PASS** (2026-12-04). **Complete; specifications approved.**

## Objective

Define the ReturnWindow MVP for human approval.

## Dependencies

[TASK-006](TASK-006.md). The human assigned this task with the scope below on 2026-12-03.

## Required context

- [Project status](../STATUS.md) and [Engineering Constitution](../CONSTITUTION.md) §§ 1, 2, 5 and 6.
- MVP capabilities and constraints given in the human's assignment.

## Authorized files

- Create this task record.
- Modify [PRODUCT.md](../specifications/PRODUCT.md),
  [REQUIREMENTS.md](../specifications/REQUIREMENTS.md) and [project status](../STATUS.md).

## Out-of-scope changes

Library choices, architecture, `ARCHITECTURE.md`, dependencies, application
code, scripts, configuration and commits.

## Acceptance criteria

- [x] Problem, target users, user journeys and MVP boundaries are defined.
- [x] Functional and non-functional requirements have unique IDs and testable acceptance criteria.
- [x] Edge cases are listed and traced to requirements.
- [x] Unresolved product decisions are listed for human approval, not assumed.
- [x] Human-approved decisions OD-01 to OD-18 applied, with date arithmetic examples (DX-01 to DX-14).
- [x] No libraries or architecture are chosen.
- [x] Human approval of open decisions OD-01 to OD-18 (2026-12-03).
- [x] Independent review (findings R-01 to R-11, corrected 2026-12-03).
- [x] Focused independent re-review of the corrections (**PASS**, 2026-12-04).

## Validation commands

```sh
node scripts/validation/validate-harness.mjs
node --test scripts/metrics/collect-usage.test.mjs scripts/validation/validate-harness.test.mjs scripts/hooks/hooks.test.mjs
git diff --check
git status --short --untracked-files=all
```

Manual: confirm every requirement ID is unique, every cited ID and OD is
defined, and every edge case cites an existing ID.

## Completion evidence

Recorded 2026-12-03.

- Validator: `Harness validation passed.`, exit 0.
- Native suite: 40 tests, 40 passed, 0 failed.
- `git diff --check`: exit 0, no output.
- Scope: only the four authorized files changed.
- Manual (scripted check): 53 requirement and edge-case IDs, no duplicates;
  every edge case cites a defined requirement; every cited OD is defined.
- Not verified: human approval and independent review are pending.

## Decision application (2026-12-03)

The human approved OD-01 to OD-18 with additional instructions (calendar
arithmetic examples, no external deduplication guarantee, bounded backup
validation claims, quota-safe writes, stable IDs, accessibility target vs.
compliance). All prior requirement and edge-case IDs are retained; added
PUR-06–07, RET-05, VIEW-07, CAL-05, DATA-05–07, PRIV-04, NFR-09–10,
DX-01–14 and EC-14–22.

Interpretations for reviewer attention:

- Warranty durations count from the purchase date (OD-04's delivery-date
  start applies to return windows only).
- 10 MB is defined as 10,485,760 bytes; warranty duration bounded to 1–600 months.
- Approved decisions are recorded in PRODUCT.md §6, not as files in
  `engineering/decisions/` (outside this task's authorized scope).

Evidence: see "Completion evidence (decision application)" below.

## Completion evidence (decision application)

Recorded 2026-12-03.

- Validator: `Harness validation passed.`, exit 0 (after removing a trailing
  blank line in this file flagged on the first run).
- Native suite: 40 tests, 40 passed, 0 failed.
- `git diff --check`: exit 0, no output.
- Scope: only the four authorized files changed.
- Reference check (scratch script): 87 IDs (requirements, DX, EC), no
  duplicates; no undefined cited IDs; all 18 ODs defined and cited; every edge
  case cites defined requirements; no stale "pending" wording.
- Date examples DX-01 to DX-13 recomputed with Python `datetime`; all match.
- Not verified: independent review is pending.

## Independent review findings and corrections (2026-12-03)

The reviewer's report was not supplied to the correcting agent; findings below
are summarized from the human's decisions that resolve them. Each decision is
recorded as an OD in PRODUCT.md §6. No requirement ID was renumbered.

| Finding | Gap | Decision | Corrections |
| --- | --- | --- | --- |
| R-01 | Archive validation omitted duplicate IDs, bad receipt references, unsupported formats. | OD-19 | DATA-03; EC-23, EC-24 |
| R-02 | No archive size or entry limits. | OD-20 | DATA-08 (new); EC-25; J7 |
| R-03 | Failure safety unclear for replace and for settings. | OD-21 | DATA-07, NFR-06; EC-20, EC-26 |
| R-04 | Repeated imports and kept-local conflicts could duplicate or misreport. | OD-22 | DATA-02, DATA-06; EC-09 |
| R-05 | Explicit deadline could precede a delivery start date. | OD-23 | RET-01, RET-05; EC-03, EC-27 |
| R-06 | Warranty duration vs. end date precedence undefined. | OD-24 | WAR-01; DX-15; EC-28 |
| R-07 | No expired-warranty filter, warranty ordering or Kept/Returned history rule. | OD-25 | PUR-06, VIEW-01, VIEW-05; EC-31; J2, J3, J5 |
| R-08 | Calendar export content and stale events undisclosed. | OD-26 | CAL-06 (new); EC-30; J6 |
| R-09 | Accessibility checks not reproducible. | OD-27 | NFR-03 |
| R-10 | Price sorting across currencies undefined. | OD-28 | VIEW-04; EC-13, EC-29 |
| R-11 | Quota failure tested only by unbounded capacity filling. | OD-29 | NFR-10, NFR-11 (new); EC-07, EC-20 |

Interpretations for re-reviewer attention:

- OD-22 (confirmed by the human 2026-12-03): re-imports may present unresolved
  conflicts again; persistent conflict-resolution history is outside MVP scope.
- MiB limits are binary (250 MiB = 262,144,000 bytes; 500 MiB = 524,288,000).
- Export/import limit mismatch resolved by OD-30 (human, 2026-12-03): exports
  meet import limits or abort with an explanation; multi-archive backups
  deferred. Applied to DATA-01, DATA-08; EC-32.
- Decisions are recorded in PRODUCT.md §6, not `engineering/decisions/`
  (outside authorized scope).

## Completion evidence (review corrections)

Recorded 2026-12-03.

- Validator: `Harness validation passed.`, exit 0.
- Native suite: 40 tests, 40 passed, 0 failed.
- `git diff --check`: exit 0, no output.
- Scope: only the four authorized files changed.
- Reference check (scratch script): 100 IDs (87 prior retained; added
  DATA-08, CAL-06, NFR-11, DX-15, EC-23 to EC-31), no duplicates, no
  undefined cited IDs; all 29 ODs defined and cited; every edge case cites
  defined requirements.
- Not verified: focused independent re-review is pending.

## Completion evidence (final decisions)

Recorded 2026-12-03.

- Applied: OD-22 refined; OD-30 added; DATA-01, DATA-06, DATA-08, EC-09
  updated; EC-32 added; PRODUCT.md J7 and out-of-scope list updated.
- Validator: `Harness validation passed.`, exit 0.
- Native suite: 40 tests, 40 passed, 0 failed.
- `git diff --check`: exit 0, no output.
- Scope: only the four authorized files changed.
- Reference check (scratch script): 101 IDs, no duplicates, no undefined
  cited IDs; all 30 ODs defined and cited; every edge case cites defined
  requirements.
- Not verified: focused independent re-review is pending.

## Final specification conflicts (2026-12-04)

The reviewer (Codex) identified two remaining conflicts; the human decided both.

| Conflict | Decision | Corrections |
| --- | --- | --- |
| Future-date rule vs. backup portability | OD-31: applies to manual creation and manual purchase-date changes only; imports preserve otherwise valid stored dates regardless of the device's local date. | PUR-01, PUR-02, DATA-01, DATA-03; EC-01; EC-33 (new); OD-03 cross-reference |
| Imported-event updates (CAL-02/EC-06 vs. CAL-06) | OD-32: ReturnWindow never updates or removes imported events; stable UIDs; update or duplication depends on the calendar application. | CAL-02, CAL-06; EC-06; J6; OD-26 cross-reference |

No MVP scope or architecture change.

## Independent approval and closeout

Recorded 2026-12-04.

- The human reported the latest focused independent re-review result as
  **PASS**. The reviewer's report was not supplied to the closing agent.
- PRODUCT.md and REQUIREMENTS.md status lines updated to **approved**; no
  requirement, decision, edge case or example text was changed.
- Next task: TASK-008 — Application Architecture.
- Validator: `Harness validation passed.`, exit 0.
- Native suite: 40 tests, 40 passed, 0 failed.
- `git diff --check`: exit 0, no output.
- Scope: only the four authorized files changed.
