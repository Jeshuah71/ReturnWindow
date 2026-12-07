# TASK-015 — Production Deployment and Release Preparation

## Objective

Prepare the first public release and record local production verification.

## Dependencies and required context

[TASK-014](TASK-014.md) independent review, [Architecture §5](../specifications/ARCHITECTURE.md#5-offline-behavior-security-and-deployment), and [release tooling approval](../decisions/ADR-004.md).

## Authorized files

- Create this task, `engineering/decisions/ADR-004.md`, `engineering/handoffs/2026-12-07-TASK-015.md`, `engineering/RELEASE.md`, `docs/screenshots/desktop.png`, `docs/screenshots/mobile.png`, `netlify.toml`, and `.github/workflows/ci.yml`.
- Modify `vite.config.ts`, `README.md`, and `engineering/STATUS.md`.
- If a release blocker is confirmed, record the exact affected source and regression-test paths here before editing, subject to the Constitution's approval boundaries.
- The requested favicon fix affects `index.html`; regression coverage is in `tests/production/pwa.spec.ts`. Chromium requested the implicit `/favicon.ico` on the existing build and received HTTP 404. The explicit icon will reuse `public/icon-192.png`, which is already precached.

## Out of scope

Dependencies, features, storage changes, remote configuration, deployment, publishing, commits, pushes, tags, and release creation.

## Acceptance criteria

- [x] Verify production journeys in isolated Chromium storage using fictional records. Inspect desktop and mobile captures. Verified by the repository Playwright Chromium fallback and the subsequent Playwright MCP review below.
- [x] Prepare Netlify build settings, HTTP security and cache policies, and GitHub Actions validation.
- [x] Document the app, workflow, available token evidence, and outstanding checks.
- [x] Pass local checks and record independent review before closing the task.

## Validation commands

Run `npm run typecheck`, `npm test`, `npm run build`, `node scripts/validation/validate-harness.mjs`, and `node --test scripts/{metrics,validation,hooks}/*.test.mjs`. Review generated `dist/_headers`, the worker and asset inventory. Exercise the production preview at 127.0.0.1:4173. Check Git status and whitespace.

## Completion evidence

### Local validation

- `npm test` passed 49 Vitest and 25 Chromium tests (23 development, two production), including offline journeys and coordinated updates. The Playwright suite reported one Dexie blocked-delete warning in its storage adapter test, which passed.
- `npm run typecheck`, `npm run build`, the harness validator, all 40 native harness tests, and `git diff --check` passed.
- CI YAML parsed locally. Netlify TOML, the generated security and cache rules, decoded HTML meta CSP parity, and service worker references passed artifact checks. Workbox reported seven precache entries (718.30 KiB). The three Vite assets in the build were content-hashed. Netlify HTTP behavior and the GitHub runner remain unverified.

### Production browser verification

Playwright MCP could not launch because system Chrome was absent. The approved Chrome installer required a sudo password. The fallback used the existing Playwright Chromium headless shell 159.0.8154.6 at `http://127.0.0.1:4173`, with separate fresh contexts for 1440×1080 desktop and 390×844 touch/mobile emulation and only fictional data.

Both contexts verified the empty first launch, disclosure reopen and dismissal across reload, the keyboard skip link and Enter activation of Add purchase, purchase creation and editing, search and clear, deletion, and persistence after reload. Both verified PNG receipt attachment, image preview and byte-identical download, individual and bulk ICS downloads with event content, ZIP export, merge restore, and byte-identical restored receipt download. Both caches contained only the seven expected app assets. There were no console errors, uncaught page errors, or observed third-party requests during these runs.

To reproduce, open the production preview in a fresh context at each viewport. Follow the first-launch storage link, close it, reload and reopen it from Data & Storage. Tab and activate the skip link, then add two fictional purchases with future deadlines, edit one, and search by retailer. Attach a PNG, preview and download it, then download individual and bulk reminder files. Export a ZIP, delete the purchase with the receipt, merge the ZIP, then download the restored receipt and compare bytes. Reload and check the library, Console, Network, and Cache Storage. Use the release checklist for platform and hosting follow-up.

The [desktop](../../docs/screenshots/desktop.png) and [mobile](../../docs/screenshots/mobile.png) captures from the Playwright Chromium fallback run were visually inspected. The dashboard columns and mobile stacking behaved as expected. No release-blocking app defect surfaced, so the changes are limited to release configuration and documentation.

### Review and activation

Independent review of the original candidate is recorded below. The favicon follow-up review is recorded below. The [release checklist](../RELEASE.md) tracks what remains before and after authorized activation. No deployment, publishing, Git history changes, tag, or release was performed.

### Exploratory Playwright MCP review and favicon follow-up

- Used `mcp__playwright__browser_navigate`, `browser_tabs`, `browser_click`, `browser_snapshot`, `browser_find`, `browser_run_code_unsafe`, `browser_evaluate`, `browser_resize`, `browser_console_messages`, `browser_network_requests`, and `browser_take_screenshot`. Ran interactive checks on the local production preview at `127.0.0.1:4173` in a fresh isolated Chromium context. Used the MCP code tool for repeated UI actions, file inputs, download streams, keyboard events, DOM measurements and a fresh-context CDP network check.
- Added five fictional purchases on 2026-12-07. Retailer search for “copper kettle” returned only Bramble Espresso Maker. The Expired return filter returned only Alder Desk Lamp. Deleting Trailcrest Hiking Boots reduced the count from five to four.

| Purchase | Observed return deadline | Observed warranty end |
| --- | --- | --- |
| Trailcrest Hiking Boots | 2026-12-11, purchase date + 21 days | 2027-11-20, +12 months. Editing to 18 months moved it to 2028-05-20 |
| Bramble Espresso Maker | 2026-12-17, delivery date + 21 days | 2028-11-16, +24 months from purchase |
| Alder Desk Lamp | 2026-11-14, purchase date + 30 days, expired | 2027-10-15, +12 months |
| Harbor Noise-Canceling Headphones | 2026-12-13, explicit override of a 30-day period | 2026-12-11, explicit override of a 3-month duration |
| Meadow Wool Throw | Not set | Not set |

- Attached a fictional 360×160 PNG, decoded its Blob preview, and confirmed the downloaded PNG matched the upload byte for byte. Individual and bulk ICS files contained two and seven all-day events respectively. Checked DTSTART dates against the displayed dates. Bulk export excluded the expired lamp return and included its active warranty.
- Exported `returnwindow-2026-12-07.zip`, deleted the boots and merged the export. Restore added one purchase, skipped four identical purchases, and reported zero replacements and kept conflicts. The restored PNG downloaded byte-identically. Remote Playwright did not expose a local path for the download, so the successful restore used the downloaded stream as the file input.
- Tab traversed the skip link, Overview, Purchases, Data & Storage and Add purchase. Enter on the skip link focused main. Enter on Add purchase focused Item name. Sequential Tab reached the editor controls and actions. Chromium briefly reported body focus at the native modal boundary before returning to the dialog, with no background controls receiving focus in the observed sequence. Escape closed the editor and restored focus to Add purchase.
- Inspected the populated 1440×1080 desktop capture (`.playwright-mcp/task015-exploratory-desktop.png`) and 390×844 mobile viewport capture (`.playwright-mcp/task015-exploratory-mobile.png`) after applying the rebuilt worker update. These are local Playwright MCP artifacts. Five purchases persisted through the update. Desktop metrics were horizontal and mobile metrics and cards stacked. Neither viewport had document-level horizontal overflow. Mobile section links reached their anchors.
- The original page logged one `/favicon.ico` 404. The rebuild explicitly linked the existing 192px brand PNG and a regression assertion covers the link. In fresh Chromium storage the browser requested `/icon-192.png` and received HTTP 200 `image/png`. No `/favicon.ico` request, console error, console warning or uncaught page error was observed in the fresh post-build check. The populated review's MCP network log contained only successful same-origin and local Blob requests. The preview CSP header still matched the configured policy. The generated headers and seven-entry precache inventory were inspected.
- Follow-up validation passed: build (7 precache entries, 718.38 KiB), type check, 49 Vitest tests, 25 Playwright suite tests, harness validator, 40 native harness tests, and Git whitespace check. No further release blocker surfaced in the exploratory checks. Mobile verification used a Chromium viewport resize. Physical mobile devices, other browsers, assistive technology, native calendar import and hosted deployment remain outside this MCP run.

## Independent release review

Claude Code, 2026-12-07: **PASS** for local deployment readiness. No release
blockers. This is not production verification.

Locally verified:

- `netlify.toml` parses: `npm run build`, publish `dist`, Node 26.14.0.
- The build emits `dist/_headers` with the CSP (including `frame-ancestors 'none'`),
  `nosniff`, `X-Frame-Options: DENY`, `no-referrer` and a Permissions-Policy.
  Shell, worker, coordination script and manifest revalidate. `/assets/*` is
  immutable, and all three files there are content-hashed. The Workbox runtime
  file falls under Netlify's default revalidation. Vite preview served the same
  security headers on `/` and `/sw.js`.
- The CI workflow is read-only (`contents: read`, no persisted credentials) and
  runs the same commands as local validation. It does not deploy.
- README features, commands, architecture diagram and privacy limits match the
  code and specifications. Both screenshots show only fictional data.
- No secrets, personal paths or emails in release files. `dist/`, test reports
  and `node_modules/` are ignored and untracked.
- Reruns: type check and build exit 0 (7 precache entries, 718.30 KiB),
  `npm test` exit 0 (Vitest 49/49, Playwright 25/25 including both production
  tests), harness validator passed, harness suite 40/40, `git diff --check` clean.
- Independent approvals are recorded for TASK-003 to TASK-014. TASK-001 and
  TASK-002 (harness foundation) still have no recorded independent review.

Not verified (production): GitHub runner execution, including setup-node support for
Node 26.14.0; Netlify build and live headers; HTTPS origin; and every open item in the
[release checklist](../RELEASE.md). Deployment still requires human approval.

## Independent follow-up review (favicon and Playwright MCP evidence)

Claude Code, 2026-12-07: **PASS** for local deployment readiness. No release
blockers. This is not production verification.

- Favicon: `index.html` links the already precached `/icon-192.png`; the built
  HTML contains the link and the production test asserts it. CSP `img-src 'self'`
  covers it. No other application code changed.
- Configuration is unchanged since the first release review: `netlify.toml`,
  generated `dist/_headers` (CSP with `frame-ancestors 'none'`, nosniff, frame
  denial, referrer and permissions policies, revalidated entry points, immutable
  hashed assets) and the read-only CI workflow. README links resolve.
- Playwright MCP evidence: the recorded exploratory run and its artifacts in
  `.playwright-mcp/` (screenshots, snapshots, two ZIPs, four ICS files) contain
  only fictional records. The artifacts were inspected but not re-executed.
- Reruns: type check and build exit 0 (7 precache entries, 718.38 KiB),
  `npm test` exit 0 (Vitest 49/49, Playwright 25/25), harness validator passed,
  harness suite 40/40, `git diff --check` clean. No secrets or personal data
  in release files.
- Approvals for TASK-003 to TASK-014 are recorded. TASK-001 and TASK-002 still
  have no recorded independent review (harness foundation, not application code).

The review required excluding `.playwright-mcp/` (860 KiB of generated review
output) from the commit. The directory is now ignored by the repository's
`.gitignore`.

At the time of this local review, GitHub Actions execution, the Netlify build,
live headers, the HTTPS origin and manual checks were still pending.

## Live production verification

On 2026-12-07, Playwright MCP exercised the deployed HTTPS origin
`https://returnwindow.netlify.app/` in isolated Chromium 159 contexts with
fictional data. The earlier local reviews predate this run. The deployed Git
revision, Netlify build settings, and GitHub Actions result were not verified.

- **HTTPS and security.** curl received HTTP 301 from the HTTP URL to the
  HTTPS origin and HTTP/2 200 from the HTTPS URL. Chromium reported TLS 1.3,
  a certificate for `*.netlify.app`, a secure context, and an empty library
  on first launch. The live CSP restricts scripts, styles, connections,
  workers and manifests to self, allows self and Blob images, and denies
  default sources, objects, base URLs, form actions and framing. Response
  headers included `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, `Permissions-Policy: geolocation=(), microphone=()`
  and HSTS with a one-year max age, subdomains and preload.
- **Caching and offline.** curl confirmed `public,max-age=0,must-revalidate`
  on `/`, `/index.html`, `/sw.js`, `/update-coordination.js` and
  `/manifest.webmanifest`. The hashed JS `index-D6UFXlvo.js` and CSS
  `index-JfOgn8B-.css` returned `public,max-age=31536000,immutable`.
  The active `/sw.js` controlled the page. Cache Storage held seven app
  entries: the shell, JS, CSS, archive worker, two icons and manifest.
  With the context offline, reload returned 200 from the service worker.
  Existing purchases persisted. Creating, editing, reloading and deleting
  a fictional purchase, downloading a receipt and ICS, and exporting a
  ZIP all succeeded offline.
- **Purchase and data workflows.** Created two purchases, searched by
  fictional retailer, edited the lamp warranty from 12 to 18 months, and
  deleted the lamp. Its Dec 1, 2026 purchase plus 30 days yielded Dec 31,
  2026, and the edited warranty ended Jun 1, 2028. Individual and bulk ICS
  exports each contained two all-day events on those dates. Attached and
  previewed a fictional 360×100 PNG. The ZIP export disclosed that it was
  unencrypted. Merging it after deletion restored one purchase, skipped one
  identical purchase, and reported zero replacements or conflicts. The
  restored receipt download matched the 10,135-byte source.
- **Keyboard, disclosures and layout.** Tab reached the skip link and Enter
  focused main. Enter opened the purchase editor from its focused button,
  initial focus landed on Item name, Tab advanced, and Escape restored focus
  to Add purchase. The first-launch disclosure described local-only storage,
  eviction risk and lack of app encryption. Dismissal persisted after reload
  and the disclosure reopened from Data & Storage. Desktop (1440×1080) had
  three overview metric columns and mobile (390×844 Chromium viewport) had
  one. Neither overflowed horizontally and mobile section links reached
  their anchors. Inspected local production captures
  `.playwright-mcp/task015-production-desktop.png` (full page) and
  `.playwright-mcp/task015-production-mobile.png` (viewport).
- **Hosting limitation.** Netlify appended a same-origin
  `/.netlify/scripts/hud?variant=public` script to the served HTML and added a
  “Powered by Netlify” iframe. Fresh startup produced four console CSP
  errors in `about:srcdoc` (two blocked inline style reports and two blocked
  inline script reports), zero warnings and no uncaught page errors.
  During offline reloads the uncached HUD script failed with
  `net::ERR_INTERNET_DISCONNECTED`. App workflows continued. The fresh
  startup and workflow network logs showed only same-origin HTTP requests
  and local Blob URLs, with no observed cross-origin requests.

### Portfolio release decision

The owner accepted the Netlify HUD errors for the non-commercial public
portfolio release. In the sampled run, CSP blocked the widget's inline
script and style attempts, the app continued to work online and offline,
and the network logs showed no cross-origin requests or purchase or receipt
uploads. Strict CSP stays in force.

TASK-015 is complete for portfolio demonstration. Commercial production
readiness and compliance are outside this closeout. CI, deployed revision
and Netlify build verification, the hosted two-tab update, cross-browser
and accessibility checks, and the remaining manual checks stay open in the
[release checklist](../RELEASE.md).
