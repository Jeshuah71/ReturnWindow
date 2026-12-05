# TASK-013 — Offline PWA

## Objective

Make the ReturnWindow production build installable and usable offline after its shell has been cached, with safe application updates.

## Dependencies and required context

[ADR-002](../decisions/ADR-002.md), [TASK-012](TASK-012.md), [architecture §4–6](../specifications/ARCHITECTURE.md) and [requirements PRIV-02–04 and NFR-04–06](../specifications/REQUIREMENTS.md). The assignment authorizes pinned dependency installation and implementation of the approved activation safeguards.

## Authorized files

- Create this task, `engineering/contracts/pwa.md`, and `engineering/handoffs/2026-12-05-TASK-013.md` if review is pending.
- Create `public/icon-192.png`, `public/icon-512.png`, `public/update-coordination.js`, `src/pwa/updates.ts`, `src/pwa/validation.ts`, `src/pwa/Controls.tsx` `tests/production/pwa.spec.ts` and `tests/production/versioned-preview.mjs`.
- Modify `package.json`, `package-lock.json`, `vite.config.ts`, `playwright.config.ts`, `src/app/main.tsx`, `src/backup/archive.worker.ts`, `src/features/purchases/Dashboard.tsx`, `src/features/receipts/Receipts.tsx`, `src/features/backup/Backup.tsx` and `engineering/STATUS.md`.

## Out of scope

Deployment, infrastructure, database schema or backup format changes, unrelated refactoring and commits.

## Acceptance criteria

- [x] Valid installation metadata and precached production shell, including the backup worker.
- [x] Offline startup and local purchase, receipt, calendar and backup operations after readiness.
- [x] Explicit updates coordinate across tabs, defer on busy or absent replies, and preserve IndexedDB.
- [x] First-launch and main-menu storage disclosure, explicit persistence request and production CSP.
- [x] Targeted production-mode Chromium coverage.
- [x] Independent review (PASS, 2026-12-05).

## Validation commands

`npm test`, `npm run typecheck`, `npm run build`, `node scripts/validation/validate-harness.mjs`, `node --test scripts/validation/*.test.mjs scripts/hooks/*.test.mjs scripts/metrics/*.test.mjs`, `git diff --check` and the scope check.

## Completion evidence

### Verified

- `npm test` exited 0 with 49 Vitest and 22 Chromium tests passing. The two production tests used Chromium 159.0.8154.6. CDP returned no installability errors.
- Production Chromium booted offline from the service worker. It created and deleted a purchase, attached and previewed a receipt, exported an iCalendar file, and exported and restored a ZIP. The test observed seven cache keys for shell assets, no purchase or receipt data in URLs, no third-party requests and no document CSP violations during the journey.
- A changed service worker and HTML revision exercised coordinated reload in two tabs. An unresponsive tab timed out, a draft survived deferral, a paused real backup completed, and a simulated shared write lease blocked activation. After activation and offline reload, the original purchase and exact receipt bytes survived.
- First-launch disclosure, reopening it after dismissal, and a simulated persistence denial passed. The production preview delivered the framing restriction in the HTTP CSP.
- `npm run typecheck` and `npm run build` exited 0. Workbox generated seven precache entries (712.21 KiB), including the bundled archive worker.
- The harness validator passed, the combined Node harness suite reported 40 passed and 0 failed, and the workspace scope and whitespace checks passed.

### Decisions and remaining verification

- The approved build-time dependency is pinned at `vite-plugin-pwa@2.0.0` (MIT), with Workbox 7.4.1. Existing direct dependency versions stayed fixed. npm warned that the transitive `glob@11.1.0` is deprecated. Native registration avoids bundling a window helper.
- Web Locks guard activation and protected UI work. Browsers without Web Locks use the close-all-windows update path. See the [offline application contract](../contracts/pwa.md).
- Native install prompts and installed launches, other browsers, the no-Web-Locks fallback, actual persistence grants and eviction, device reboot and deployed HTTP headers were not exercised. The write deferral fixture simulated the shared lease rather than pausing an IndexedDB commit.
- See [Independent review](#independent-review).

## Independent review

Claude Code, 2026-12-05: **PASS**, no blocking defects. Reviewed against
Architecture §§4–5, PRIV-02–04, NFR-04–06 and the [offline application contract](../contracts/pwa.md).

- Caching: the generated precache holds seven shell entries (HTML, manifest, two
  icons, CSS, app and archive worker bundles); no runtime caching route exists.
- Updates: activation requires an explicit click, every in-scope window's
  acknowledgement within 3 s, an exclusive Web Lock taken without waiting and an
  unchanged window list. Open dialogs, protected operations or a held reservation
  defer it. Every UI database write (purchase add, update and delete, receipt attach
  and remove, export date and restore) runs under the shared lock. Updates do not
  touch IndexedDB, and the schema is unchanged.
- Disclosure covers the PRIV-03 points, opens on first launch and is reachable
  from Storage and privacy. Only the explicit button requests persistence.
- CSP: the meta policy and the `dist/_headers` HTTP policy were inspected in the
  build output.

Reviewer reruns: `npm test` exit 0 (Vitest 49/49, Playwright 22/22 including both
production tests), `npm run typecheck` and `npm run build` exit 0, harness
validator passed, harness suite 40/40, `git diff --check` clean.

Non-blocking observations:

- A tab that misses the reservation keeps old code after activation. Cleanup of
  outdated precaches can then make old lazy assets such as the archive worker fail
  offline until reload. No data is affected; the tab is offered a reload.
- The busy-write deferral used a simulated shared lease, not a paused IndexedDB commit.

Still unverified: native install prompts and installed launches, other browsers,
the no-Web-Locks fallback, actual persistence grants and eviction, device reboot
and deployed HTTP CSP delivery.
