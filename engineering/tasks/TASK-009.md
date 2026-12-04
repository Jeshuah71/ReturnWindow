# TASK-009 — First Working Application

## Objective

Deliver a local-first purchase dashboard with durable CRUD, return deadlines,
warranties, and search and filtering.

## Dependencies

Approved [product](../specifications/PRODUCT.md), [architecture](../specifications/ARCHITECTURE.md),
and [ADR-002](../decisions/ADR-002.md). The task authorizes installing the approved
React, TypeScript, Vite, Dexie, Zod, Vitest and Playwright stack and required typings.

## Required context

Architecture sections 1–3 and 6–7. Requirements PUR, RET, WAR and VIEW.

## Authorized files

- Create `package.json`, `package-lock.json`, `index.html`, `tsconfig.json`,
  `vite.config.ts`, and `playwright.config.ts`.
- Create `src/app/main.tsx`, `src/domain/purchases.ts`, `src/domain/dates.ts`,
  `src/domain/currencies.ts`, `src/domain/purchases.test.ts`,
  `src/features/purchases/Dashboard.tsx`, `src/features/purchases/PurchaseForm.tsx`,
  `src/storage/purchases.ts`, `src/styles/app.css`, and `tests/e2e/purchases.spec.ts`.
- Create `engineering/contracts/purchases.md` and
  `engineering/handoffs/2026-12-04-TASK-009.md` if review remains pending.
- Modify this task record and `engineering/STATUS.md`. Dependency installation
  and build may produce ignored local outputs. Initial Git status was clean.

## Out-of-scope changes

Receipt attachments, backup archives, calendar export, PWA, new infrastructure
and planning documents, harness or policy edits, commits and subagents.

## Acceptance criteria

- [x] Responsive purchase dashboard with durable create, edit and confirmed delete.
- [x] Validated forms, deterministic deadlines and warranty dates, search, filters and empty states.
- [x] Core logic tests, browser IndexedDB persistence tests and all validation commands pass.

## Validation commands

```sh
npm test
npm run typecheck
npm run build
node scripts/validation/validate-harness.mjs
node --test scripts/validation/*.test.mjs
git status --short --untracked-files=all
git diff --check
```

## Completion evidence

Implementation verified. See [independent approval and closeout](#independent-approval-and-closeout).

- `npm test` passed 30 domain unit cases and 4 Playwright tests in Chromium
  159.0.8154.6. Browser coverage included IndexedDB reopen and reload,
  confirmed/cancelled deletion, stale writes, injected transactional rollback,
  cross-tab refresh, local midnight, and keyboard dismissal at 320 CSS px.
- `npm run typecheck` passed using strict TypeScript 7.0.2.
- `npm run build` passed with Vite 8.4.1.
- The harness validator printed `Harness validation passed.` Its test file
  passed 13 of 13 tests.
- `git status --short --untracked-files=all` matched authorized scope.
  `git diff --check` and untracked-file Git whitespace checks passed.
- Node v26.14.0 and npm 11.21.3 were used. Pinned direct versions are in
  [package.json](../../package.json) and the dependency graph is in
  [package-lock.json](../../package-lock.json). Installation reported zero
  vulnerabilities. Lockfile license declarations are Apache-2.0, BSD-3-Clause,
  ISC, MIT, and MPL-2.0. The tested browser required no app runtime service.
- Purchase persistence tests exercise the real Dexie adapter using Chromium.
  Broader browser and accessibility verification remains pending.

Run locally with `npm ci` then `npm run dev`. To reproduce browser tests on a
fresh machine, install Chromium with `npx --no-install playwright install chromium`
before running `npm test`. See the [purchase contract](../contracts/purchases.md)
and [review handoff](../handoffs/2026-12-04-TASK-009.md).

## Independent approval and closeout

- On 2026-12-04, the human reported that independent review passed with no
  blocking defects and directed TASK-009 to be finalized. The reported review
  results were 30 passing unit tests, 4 passing browser tests, 40 passing harness
  tests, a passing type check, and a successful production build.
- Browser automation covered Chromium. Full functional verification on stable
  Safari, Chrome, Firefox and Edge remains open under NFR-09.
- Accessibility evidence includes the Chromium keyboard dismissal check at
  320 CSS px. The automated accessibility audit, full keyboard journey checks,
  Safari with VoiceOver, Firefox with NVDA, and manual verification of focus,
  labels, announcements, colour-independent status, 200% zoom and reduced
  motion remain open under NFR-03. WCAG 2.2 AA conformance requires a full audit.
- TASK-009 is complete. Next is TASK-010 — Receipt Management.
