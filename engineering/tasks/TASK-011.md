# TASK-011 — Calendar Reminders

## Objective

Export eligible return and warranty deadlines to a local iCalendar file.

## Dependencies

[TASK-009](TASK-009.md), [TASK-010](TASK-010.md) and approved [ADR-002](../decisions/ADR-002.md).

## Required context

[Requirements](../specifications/REQUIREMENTS.md) CAL-01–06, PUR-06 and DX-14.
[Product decisions](../specifications/PRODUCT.md) OD-09, OD-25, OD-26 and OD-32.
[Architecture](../specifications/ARCHITECTURE.md) sections 3 and 6 validation.

## Authorized files

- Create `src/calendar/ics.ts`, `src/calendar/ics.test.ts`,
  `tests/e2e/calendar.spec.ts`, `engineering/contracts/calendar.md`, and this record.
- Modify `src/features/purchases/Dashboard.tsx` and `engineering/STATUS.md`.
- Validation may produce ignored local outputs. Initial Git status was clean.

## Out-of-scope changes

New dependencies, infrastructure, calendar account integration, storage changes,
unrelated refactoring, subagents and commits.

## Acceptance criteria

- [x] Individual and bulk downloads contain eligible return and warranty
  dates, including today, with stable UIDs and 3-day and 1-day display alarms.
- [x] Every download requires confirmation after disclosure. Cancellation and
  empty exports produce no file. Only the approved user content is included.
- [x] Calendar dates, iCalendar escaping and UTF-8 folding pass fixtures.
- [x] Keyboard-operable controls and Chromium download regressions pass.
- [ ] CAL-05 single and bulk imports verified in Apple Calendar and Google Calendar.

## Validation commands

```sh
npm test
npm run typecheck
npm run build
node scripts/validation/validate-harness.mjs
node --test scripts/validation/*.test.mjs scripts/hooks/*.test.mjs scripts/metrics/*.test.mjs
git status --short --untracked-files=all
git diff --check
```

## Completion evidence

- `npm test` passed 49 Vitest and 11 Chromium Playwright tests. Calendar tests
  covered local date at a UTC date boundary, inclusion and status rules, stable
  UIDs, both alarms, escaping and folding, individual and unfiltered bulk
  downloads, disclosure, keyboard cancellation and focus return, empty export
  and a 320 CSS px dialog.
- `npm run typecheck` and `npm run build` passed. The harness validator
  printed `Harness validation passed.` All 40 harness tests passed.
- Git status showed only authorized files and `git diff --check` passed.
- Independent review and CAL-05 Apple Calendar and Google Calendar import
  checks are pending. Confirm dates and record supported alarms for both
  individual and bulk imports before closing the task.

## Independent review

Claude Code independently reviewed TASK-011 on 2026-12-04 and returned **PASS**
with no blocking defects. The review covered iCalendar structure, text
escaping, UTF-8 octet folding, stable UIDs, date-only events, -P3D and -P1D
display alarms, purchase eligibility (CAL-01, CAL-03, DX-14) and the CAL-06
disclosure. Reviewer reruns all passed: 49 Vitest and 11 Chromium Playwright
tests, type check, production build, harness validator, 40/40 harness tests and
`git diff --check`.

Not verified: CAL-05 Apple Calendar and Google Calendar imports remain pending
manual verification. The task stays open until those imports are recorded.
Non-blocking note: the export dialog does not name the purchase for a
single-item export.
