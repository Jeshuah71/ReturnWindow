# TASK-014 — UI Polish and Quality Assurance

## Objective

Refine the purchase dashboard into a compact, accessible light-theme application.

## Dependencies

[TASK-009](TASK-009.md) through [TASK-013](TASK-013.md), independently reviewed.

## Required context

Product journeys J1–J8, requirements VIEW, PRIV and NFR, and the independent review observations in TASK-009 through TASK-013.

## Authorized files

- Create this task and its handoff.
- Modify `src/features/purchases/Dashboard.tsx`, `src/features/purchases/PurchaseForm.tsx`, `src/features/backup/Backup.tsx`, `src/backup/archive.worker.ts`, `src/pwa/Controls.tsx`, `src/styles/app.css`, `tests/e2e/purchases.spec.ts`, `tests/e2e/calendar.spec.ts`, `tests/e2e/backup.spec.ts`, and `engineering/STATUS.md`.
- Use temporary local scripts and screenshots outside the repository for visual QA.

## Out-of-scope changes

Dependencies, infrastructure, schemas, storage semantics, security controls, product rules, and commits.

## Acceptance criteria

- [x] Overview, Purchases, and Data & Storage are directly navigable. Overview metrics reflect the full library.
- [x] Deadline cards, purchase list, forms, dialogs, empty states and disclosures use consistent responsive styling and keyboard focus.
- [x] Backup reminder offers an inline export action. Individual calendar confirmation names its purchase.
- [x] Existing workflows remain usable. Record desktop and mobile screenshot review, automated checks, and remaining manual verification.

## Validation commands

`npm test`, `npm run typecheck`, `npm run build`, `node scripts/validation/validate-harness.mjs`, `node --test scripts/validation/*.test.mjs scripts/hooks/*.test.mjs scripts/metrics/*.test.mjs`, `git status --short --untracked-files=all` and `git diff --check`. Use local Chromium for screenshot and keyboard checks. Independent review is required before closure.

## Completion evidence

- `npm test` passed 49 Vitest tests and 25 Chromium Playwright tests, including production offline and update flows. `npm run typecheck` and `npm run build` passed. The harness validator passed and the full harness suite returned 40 passed, 0 failed. Scope and whitespace checks passed.
- Used same-page section links to retain purchase filters and keep each workflow available from a stable heading. Regression tests exercise keyboard navigation, 320 CSS px fit and focus restoration, live counts, individual calendar export disclosure, inline backup export, export error wording, and a stale restore preview after a second tab changes the library.
- Reviewed local Chromium screenshots using synthetic data at 1440 × 1000 and 390 × 844, plus a 320 × 720 editor and the desktop first launch. Refined purchase action alignment and made Save and Cancel persistent while the purchase form scrolls. Temporary evidence is under `/tmp/returnwindow-task014/`.
- Local headless Chromium 159.0.8154.6 on arm64 macOS 27.2.1 at 320 × 720. With 1,000 synthetic purchases and zero receipts in the Vite development app, input event to results-count DOM update measured 10, 49, 5, 23, and 2 ms for five search changes and 24 ms for a retailer filter. The local QA script at `/tmp/returnwindow-task014-qa.mjs` contains the fixture and measurement steps. This measures DOM updates before paint.
- The same script sampled 109 rendered text and solid-background pairs in the populated mobile view. The lowest ratio was 6.47:1, with zero below 4.5:1. The check covered computed styles and excluded disabled controls. The full accessibility audit stays open.
- Existing real 1 MiB bounded Chromium quota checks passed for merge and replace. A receipt attach still uses injected failure coverage. Real bounded purchase-save and receipt-attach checks and per-browser capacity measurements are open.

## Verification still open

- Full accessibility audit, keyboard journeys J1–J8, status announcements, 200% zoom, reduced motion, Safari with VoiceOver and Firefox with NVDA.
- Full functional checks in current stable Safari, Chrome, Firefox and Edge, real-device camera capture, deployed HTTP CSP, and a comprehensive feature-by-feature network audit. Native install prompts and launches, actual storage persistence grants and eviction, device reboot, and the no-Web-Locks update fallback remain unverified.
- Apple Calendar and Google Calendar imports (CAL-05). Numeric peak memory near the archive limits remains unmeasured.
- TASK-013’s missed-reservation caveat remains open. An outdated tab may need a reload before it can load old lazy assets offline. The existing browser test simulates a busy writer with a held lease.
- No commit created.

## Independent review

Claude Code, 2026-12-05: **PASS**, no release-blocking defects.

- Code: the redesign rearranges rendering only. Every database write stays under
  `protectOperation`; storage, schema, CSP, service worker and backup logic are
  unchanged apart from export error wording. Overview metrics use the full library
  and match the deadline lists. Dialog titles now use unique IDs.
- Earlier findings: TASK-012's export error suffix, inline reminder action and
  missing preview-token regression are resolved with tests; TASK-011's
  individual export confirmation names the purchase.
- Screenshots (reviewer rerun of the QA script into a private scratch folder):
  1440 × 1000 desktop, 390 × 844 mobile, 320 × 720 editor and desktop first
  launch. No horizontal overflow at 320 px, metrics agree with the deadline cards,
  and form actions stay visible.
- Performance and contrast reproduced in two reruns (Chromium 159.0.8154.6,
  development build, 1,000 purchases): search 9, 45, 4, 23 and 3 ms; retailer
  filter 22 ms; 109 pairs, minimum contrast 6.47:1. These are pre-paint DOM timings.
- Reruns: `npm test` exit 0 (Vitest 49/49, Playwright 25/25 including production),
  type check and build exit 0 (7 precache entries), harness validator passed,
  harness suite 40/40, `git diff --check` clean.

Non-blocking observation: the full storage disclosure now opens on first launch
below the fold in Data & Storage, reached through an overview callout. PRIV-03
content and main-menu access are intact. Confirm this placement in the
accessibility and product walkthrough.

Pending manual verification, not release blockers for this task: everything
under "Verification still open" above.
