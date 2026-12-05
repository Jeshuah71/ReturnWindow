# TASK-012 — Backup and Restore

## Objective

Implement local ZIP backup and atomic, previewed restore with merge and replace.

## Dependencies

TASK-009–011, ADR-002, ADR-003 and human assignment authorizing the ZIP dependency.

## Required context

Architecture §4, DATA-01–03 and DATA-05–08, PRIV-04, OD-10/11/16/19–22/30/31/33 and the purchase and receipt contracts.

## Authorized files

- Create this task, `engineering/contracts/backup.md`, `src/backup/{archive,manifest,plan,archive.worker}.ts`, `src/features/backup/Backup.tsx`, `tests/e2e/backup.spec.ts` and a TASK-012 handoff if needed.
- Modify `engineering/STATUS.md`, `package.json`, `package-lock.json`, `src/storage/purchases.ts`, and `src/features/purchases/Dashboard.tsx`.

## Out of scope

Portable settings beyond the approved policy, delete-all, PWA, external transmission and commits.

## Acceptance criteria

- Full bounded archive export with confirmation and successful-export reminder tracking.
- Validated, cancelable import with grouped conflict choices, accurate counts and atomic writes.
- Targeted archive, conflict, cancellation and rollback regressions.

## Validation commands

`npm test`, `npm run typecheck`, `npm run build`, `node scripts/validation/validate-harness.mjs`, `node --test scripts/validation/*.test.mjs scripts/hooks/*.test.mjs scripts/metrics/*.test.mjs`, and `git diff --check`.

## Completion evidence

- `npm test` passed with 49 Vitest tests and 20 Chromium tests (9 new backup tests). `npm run typecheck` and `npm run build` exited 0.
- The harness validator reported “Harness validation passed.” The complete harness suite passed 40/40. `git diff --check` passed.
- Chromium 159.0.8154.6 ran a separate production-preview export and repeated merge. The generated worker loaded from the app origin and observed requests were all same-origin.
- A Chromium archive experiment round-tripped 48 synthetic 10 MiB PDFs across ten purchases and a 16 MiB note. The second run produced a 518,749-byte ZIP and recovered 503,316,480 receipt bytes and 16,777,216 note characters. The over-limit browser suite separately rejected 251 MiB compressed, 510 MiB declared expanded, and 10,001 entries.
- The zip.js 2.25.1 lockfile entry is BSD-3-Clause and has no runtime transitive dependencies. A Node 26.14.0 decoder probe used a 24 MiB zero-filled entry and an aborting sink. The job stopped after one 65,536-byte output chunk. Source inspection found a whole central-directory read, so the version-1 profile limits metadata reads to 2 MiB while streaming payloads one entry at a time.
- Chromium's 1 MiB CDP quota override caused real IndexedDB commit failures for adapter merge and replace with a 10 MiB receipt. Transactions preserved all stores. The same override did not reliably force failure through the ZIP UI. The UI regression instead injects a quota exception at the settings write and verifies rollback and accessible feedback.
- All current settings stay device-local under Architecture §4. Counts and cross-owner conflicts follow the [backup contract](../contracts/backup.md).
- Stable Safari, Firefox and Edge, assistive technology and numeric peak-memory profiling remain unverified. No commit created.

## Independent review

Claude Code, 2026-12-05: **PASS**, no blocking defects. Reviewed against DATA-01–03,
DATA-05–08, PRIV-04, Architecture §4 and the [backup contract](../contracts/backup.md).

Reviewer reruns: Vitest 49/49 and Chromium 20/20 (`npm test`), `npm run typecheck`
and `npm run build` exit 0, harness validator passed, harness suite 40/40, and
`git diff --check` clean. The Chromium 1 MiB CDP quota test (merge and replace
rollback) and the 251 MiB, 510 MiB and 10,001-entry rejection test passed on rerun.
The 48 × 10 MiB round-trip experiment, the Node decoder probe and the same-origin
worker observation were not rerun.

Ad-hoc reviewer probes (scratch only, not added to the suite) passed: a change made
through a second connection between preview and confirm was rejected with the
"changed since the preview" message and no import; a full-field purchase with a
future date and PDF receipt round-tripped as identical; a merge moved a receipt to
a new owner only when the old group was replaced, counting 1 added and 1 replaced.

Non-blocking observations:

- No committed regression covers the preview-to-confirm token conflict.
- The manifest is parsed as one string and is bounded only by the 500 MiB
  expanded limit; worker peak memory near that bound is unmeasured.
- Every export error is suffixed "Split backups are unavailable.", including
  receipt verification failures that are not limit errors.
- The reminder is a text hint beside the Export button, not an inline action.

Still pending: Safari, Firefox and Edge; assistive technology; numeric peak memory.
