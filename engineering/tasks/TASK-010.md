# TASK-010 — Receipt Management

## Objective

Let users attach, preview, download and remove receipts stored only on the
device, within the approved type, size and count limits.

## Dependencies

[TASK-009](TASK-009.md) complete. Approved [requirements](../specifications/REQUIREMENTS.md),
[architecture](../specifications/ARCHITECTURE.md) and [ADR-002](../decisions/ADR-002.md).
The human assigned this task on 2026-12-04 and authorized creating this record.

## Required context

Requirements RCT-01 to RCT-04, PUR-03, NFR-06, NFR-08, NFR-11, EC-07, EC-11 and
EC-22. Architecture sections 1, 2 (receipts) and 5 (Blob URLs, errors).
[Purchase contract](../contracts/purchases.md).

## Authorized files

- Create `src/receipts/files.ts`, `src/receipts/files.test.ts`,
  `src/features/receipts/Receipts.tsx`, `tests/e2e/receipts.spec.ts`,
  `engineering/contracts/receipts.md`, and
  `engineering/handoffs/2026-12-04-TASK-010.md` if review remains pending.
- Modify `src/storage/purchases.ts`, `src/features/purchases/Dashboard.tsx`,
  `src/styles/app.css`, `engineering/contracts/purchases.md`, this task
  record and `engineering/STATUS.md`. Build and tests may produce ignored
  local outputs. Initial Git status was clean.

## Out-of-scope changes

Backup archives, calendar export, PWA and CSP, schema version changes, new
dependencies or infrastructure, unrelated refactoring, harness or policy
edits, commits and subagents.

## Acceptance criteria

- [x] Receipts attach from a file picker and a camera-capable input and are
      retrievable byte-for-byte after reload, with filename and type preserved (RCT-01).
- [x] JPEG, PNG, WebP and PDF are identified by content; PDFs with an incomplete
      signature are refused and others accepted as opaque, with a disclosure (EC-11, OD-33); other types, files over
      10,485,760 bytes and a sixth receipt are refused with a message naming the
      limit, leaving existing data unchanged (RCT-04, EC-11, EC-22).
- [x] Images preview in-app via revoked Blob URLs; undecodable images show as
      unreadable; any receipt downloads with a safe original filename; PDFs
      download without an embedded frame (RCT-02).
- [x] A single receipt is removed after confirmation; cancelling keeps it; the
      purchase remains (RCT-03). Purchase deletion still cascades atomically (PUR-03).
- [x] Storage and quota failures show plain-language errors and store nothing
      partial (NFR-06, NFR-08, EC-07).
- [x] Unit and browser regression tests and all validation commands pass.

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

Implemented 2026-12-04; independently approved and closed 2026-12-04 (see
[closeout](#independent-approval-and-closeout)). See the
[receipt contract](../contracts/receipts.md) and
[review handoff](../handoffs/2026-12-04-TASK-010.md).

- `npm test` passed 39 Vitest cases (9 new receipt-file cases) and 8 Playwright
  tests in Chromium (4 new). Browser coverage: picker and `capture="environment"`
  camera input, byte-for-byte download after reload with safe filenames, content
  type refusal (misleading `.jpg`, HEIC), 10,485,761-byte refusal, sixth-receipt
  refusal, Blob URL image preview, unreadable corrupt image, no PDF frame,
  cancelled and confirmed removal with focus return, purchase cascade,
  injected write rollback, injected QuotaExceededError and 320 CSS px fit.
- `npm run typecheck` passed. `npm run build` passed with Vite 8.4.1.
- Harness validator printed `Harness validation passed.`; its tests passed 13/13.
- `git status --short --untracked-files=all` matched authorized scope;
  `git diff --check` and untracked-file whitespace checks passed.
- NFR-11 real bounded quota is **not verified**: `Storage.overrideQuotaForOrigin`
  on a page CDP session had no effect (estimate stayed 10,737,491,968 bytes) and
  a browser session returned `Internal error`. The quota test uses the
  architecture's injected-QuotaExceededError fallback inside a real IndexedDB
  transaction after the receipt write; no fixture bound applies.
- Receipt ordering is by filename then ID because the approved schema stores no
  attachment time. PDFs download only (no in-app open), per architecture §2.
- Cross-browser, real-device camera, CSP and accessibility audits remain open.

## Review corrections (2026-12-04)

Independent review (Codex) raised two blockers, now corrected:

- **EC-11**: a header-only `%PDF-` file was accepted. PDFs now require a
  versioned header and `%%EOF` in the final 1,024 bytes (bounded structural
  check, not full validation) and are otherwise refused as unreadable.
- **NFR-08**: a rejected SHA-256 digest left the dialog busy. `prepareReceipt`
  now returns a refusal and `attach` resets busy state in `finally`; the error
  shows in the `role="alert"` region, focus returns to *Choose files*, retry
  and *Done* work and existing receipts are unchanged.

Regression tests: 3 Vitest cases (envelope bounds, header-only PDF, digest
rejection) and 1 Chromium test (truncated PDF refusal; injected digest
rejection, recovery, retry, dismissal, persistence after reload).

Validation: `npm test` 42 Vitest + 9 Playwright passed; `npm run typecheck`
and `npm run build` passed; harness validator passed, its tests 13/13;
`git diff --check` passed. Re-review pending.

## Review corrections, round 2 (2026-12-04)

- **EC-11**: `%PDF-1.7\n%%EOF` was accepted. The marker check is replaced by
  `isStructurallyValidPdf`, which resolves the catalog and page tree through
  the cross-reference data ([contract](../contracts/receipts.md)). No
  dependency: `pdf-lib` is unmaintained (1.17.1, 2022); `pdfjs-dist` (6.5.438,
  37.6 MB unpacked, worker) rebuilds broken cross-references, so it would
  accept truncated files. NFR-08 code is unchanged.
- Tests: valid classic, compressed object/xref-stream and incremental PDFs;
  every truncation of two valid fixtures; 11 corrupt variants; a Chromium
  `page.pdf()` file accepted and downloaded byte-for-byte, its truncation and
  the body-less file refused in the browser. Ad hoc: macOS `cupsfilter` and
  Chromium PDFs accepted, both truncated by 20 bytes refused.
- Validation: `npm test` 48 Vitest + 9 Playwright passed; type check, build,
  harness validator and its 13/13 tests passed; `git diff --check` passed.
- Unverified: real-world object-stream PDFs (no local generator); Safari,
  Firefox and Edge `DecompressionStream` behaviour.

## Human-approved scope change: opaque PDFs (2026-12-04)

The human simplified PDF validation for the MVP (OD-33,
[ADR-003](../decisions/ADR-003.md)) and authorized revising EC-11, RCT-02,
architecture §2, PRODUCT, ADR-003 and the files above. This supersedes the
round 2 structural parser.

- `isStructurallyValidPdf` and its parser are removed. `hasCompletePdfSignature`
  checks a versioned header and a `%%EOF` marker in the last 1,024 bytes; other
  PDFs are stored byte-for-byte as opaque, download-only attachments.
- The receipt dialog discloses that PDF readability, structural integrity and
  safety are not checked. Image validation and SHA-256 handling are unchanged.
- Tests: parser cases replaced by signature cases (header variants, missing,
  truncated and out-of-window markers, opaque body); the Chromium test now
  accepts an opaque PDF byte-for-byte, refuses truncated and header-only PDFs
  and checks the disclosure and absence of PDF preview.
- Validation: `npm test` 44 Vitest + 9 Playwright passed; `npm run typecheck`
  and `npm run build` passed; harness suite 40/40 passed (see report).
- Accepted risk: damaged PDFs with intact markers are stored as attachments.

## Independent approval and closeout

- Final independent review (Claude Code, 2026-12-04) against OD-33,
  [ADR-003](../decisions/ADR-003.md), RCT-01 to RCT-04 and EC-11 returned
  **APPROVE** with no blocking defects. PDF handling matches the opaque
  approach: content-type detection, versioned `%PDF-d.d` header and `%%EOF`
  in the last 1,024 bytes, byte-for-byte storage, download only, no
  preview, frame or parser remnants, and the in-dialog disclosure. Size,
  count, rollback, quota and cascade paths were checked.
- Review validation on the uncommitted working tree: `npm test` passed
  44 Vitest and 9 Chromium Playwright tests; `npm run typecheck` and
  `npm run build` passed; the harness validator printed
  `Harness validation passed.`; the complete harness suite passed 40/40;
  `git diff --check` passed.
- Accepted limitations: PDFs are opaque, download-only attachments; only a
  versioned header and a `%%EOF` marker in the last 1,024 bytes are checked, so
  damaged PDFs with intact markers are stored. Receipts are ordered by filename
  then ID because the schema stores no attachment time.
- Pending verification, still open: NFR-11 real bounded quota (the CDP quota
  override had no effect; only the injected QuotaExceededError fallback is
  tested); Safari, Firefox and Edge, including `DecompressionStream` behaviour
  (NFR-09); real-device camera capture; CSP; and the accessibility audit
  (NFR-03).
- The work is not committed.
- TASK-010 is complete. Next is TASK-011 — Calendar Reminders.
