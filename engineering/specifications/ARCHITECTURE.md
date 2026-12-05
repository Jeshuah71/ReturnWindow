# ReturnWindow — Application Architecture

Status — **Approved** 2026-12-04 under [ADR-002](../decisions/ADR-002.md)
after independent review (PASS with conditions, resolved below). [PRODUCT](PRODUCT.md) and
[REQUIREMENTS](REQUIREMENTS.md) govern behavior.

## 1. Application structure

One browser application and one static build form a modular monolith. React
renders the screens. TypeScript runs in strict mode with a separate type check.
The database is authoritative for saved state.

| Proposed path | Responsibility |
| --- | --- |
| `src/app/` | Entry point, screen selection, shared committed data queries, local-date clock, update and fatal-error UI |
| `src/domain/` | Types, validation rules, calendar arithmetic, status, search, sorting, filters and reminder eligibility. Pure functions with explicit inputs |
| `src/features/{purchases,overview,receipts,backup,settings}/` | Screens, forms, preview and confirmation, operation status, accessibility |
| `src/storage/` | Dexie schema and migrations, indexed queries, transactional writes and change observation |
| `src/receipts/`, `src/backup/`, `src/calendar/` | File validation and object URL lifecycle, ZIP codec and import planning, RFC 5545 serialization respectively |
| `src/styles/`, `public/`, `tests/e2e/` | Local CSS tokens and layout, static icons, production-build browser journeys |

Features call concrete storage and file operations. The backup workflow
orchestrates codec, domain and storage and delegates commit to storage. Domain
code imports neither UI nor browser adapters. Zod parses unknown data at
boundaries and domain rules supply cross-field validation for forms and imports.
Use React state for drafts, filters and operation progress. Derive views from
committed rows and today's date. Use Dexie's core `liveQuery` API to refresh
committed metadata across tabs. Document module interfaces in contracts as each
implementation task introduces them. [React state](https://react.dev/learn/managing-state) · [Zod parsing](https://zod.dev/basics) · [Dexie live queries](https://dexie.org/docs/The-Main-Limitations-of-IndexedDB)

## 2. Local schema, writes and receipts

Use one origin-scoped IndexedDB database via Dexie, initially schema version 1.

| Store and keys | Stored data |
| --- | --- |
| `purchases`, primary `id` | UUID v4, item name, purchase date, optional retailer, price, delivery date and notes, and `open\|returned\|kept` status. Return input has explicit start selection (purchase by default), optional whole days and optional explicit deadline. Optional embedded warranty has months and/or explicit end date |
| `receipts`, primary `id`, nonunique index `purchaseId` | UUID v4, owning purchase UUID, original filename, verified MIME type, byte size, SHA-256 digest and original Blob. Each purchase owns zero to five receipts |
| `settings`, singleton primary `id` | Disclosure acknowledged flag, first local insertion date for the current nonempty library, optional last successful backup export date, and an opaque mutation token for preview and stale-edit detection. Absence supplies defaults |

Generate IDs locally with `crypto.randomUUID()` and preserve on import.
Enforce ownership, existence and the receipt limit in write transactions.
Generate a fresh mutation token per successful data mutation. Recheck current
rows and the expected token when applying a confirmed change. A stale edit or
preview requires refreshing before retry. Delete-all clears all three stores
in one transaction and returns the next launch to defaults. Deleting a purchase
cascades to its receipts. Validate and hash files before opening write
transactions. Let database errors abort, and publish success after commit.
Metadata queries exclude receipts from overview and search. Load attachments by
purchase only when needed.

Price is an optional pair of ISO 4217 code and canonical nonnegative integer
minor units stored as a decimal string. Use a bundled ISO table with source
and version recorded, exact decimal parsing, integer comparison, and locale
formatting that preserves precision. Require explicit currency selection.
Deadline status, derived dates and formatted text are computed on demand.

Use additive schema migrations with explicit Dexie versions and transactional
upgrade steps. Validate prior-version fixtures, including rollback on injected
failure. On version change close old tabs' database connections and prompt
reload. Surface blocked upgrades or incompatible databases without deleting
data. Version ZIP formats separately and dispatch supported versions through
explicit validation/conversion. [Dexie versioning](https://dexie.org/docs/Tutorial/Design) · [IndexedDB transactions and upgrades](https://www.w3.org/TR/IndexedDB/) · [ISO 4217 maintenance agency](https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html)

Use a camera-capable file input and a regular picker. Check bytes and file
signatures for JPEG, PNG, WebP and PDF, reject unsupported types and enforce
10,485,760 bytes per receipt. Signatures establish type, with image decode
errors shown as unreadable. PDFs are opaque: a bounded header and end-marker
check only, no parsing, rendering or structural validation, and a disclosure
that readability and safety are not verified (OD-33, [ADR-003](../decisions/ADR-003.md)). Preserve original bytes and filename. Images use temporary
Blob URLs in image elements. Offer PDF download with a safe filename and no
embedded PDF frame. Revoke URLs when views close or downloads finish handoff,
and discard transient references. Keep data out of localStorage and Cache Storage.

## 3. Dates, deadlines and calendar export

Store validated Gregorian calendar dates as canonical strings. Use
four-digit years 0001–9999 as the interoperable date representation. Reject
any derived deadline or warranty end beyond 9999-12-31 with a field-level
error on entry and as invalid data on import. Support years 0001–0099 without
two-digit-year mapping: do not rely on `Date.UTC` or `new Date(y, …)` for
them; use pure ordinal arithmetic or `setUTCFullYear`, and test both bounds.
Convert calendar components to integer day ordinals for comparison, addition
and differences. Add months by moving year and month then clamping the day.
Format date-only values with a UTC-pinned formatter so they display unchanged
across time zones. The app reads today from the device's local year, month and
day, refreshing at local midnight, on focus/visibility and with a periodic
foreground clock check for time zone and clock changes.

Use explicit deadline over days and explicit warranty end over months.
Return periods start on day zero from the selected purchase or delivery date.
Warranty months start at purchase. Validate delivery and selected-start
constraints before save. Apply the future purchase-date check only on manual
creation and manual changes to that date. Imported valid dates survive intact.
Share eligibility and classification across overview, filters and export.
Open returns classify as Not set, Open (>7), Due soon (1–7), Last day (0) or
Expired (<0). Open and Kept warranties classify as Not set, Active (>30),
Expiring soon (0–30) or Expired (<0). Returned items remain searchable history.

For overview, group and order returns and expiring warranties as specified in
VIEW-01 and keep expired returns separate. For purchase lists, normalize
search terms, names, retailers and notes by decomposing Unicode, removing
combining marks and applying consistent case folding. Combine substring
search with filters using AND. Keep missing values last in either sort
direction, with a stable ID tie-breaker. Gate exact minor-unit price
comparison on a single selected currency.

One pure serializer emits all-day `DTSTART;VALUE=DATE` events with stable UIDs
from purchase UUID and deadline kind, required calendar/event metadata and
DISPLAY alarms at `-P3D` and `-P1D`. Include eligible deadlines from today
onward, and only item, retailer and deadline type as user content. Escape text,
fold at UTF-8 octet boundaries and use CRLF. Show the approved disclosure before
download. No calendar API is used. [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545)

## 4. Backup format, resource limits and atomic import

Propose a version-1 ZIP containing `manifest.json` (UTF-8 JSON with format
identifier/version, purchase records and receipt metadata) and
`receipts/<receipt UUID>` entries. Receipt metadata includes owner ID,
filename, type, size and SHA-256 digest. Settings are device-local. Merge
preserves settings and replace replaces purchases and receipts while preserving
device settings. Delete-all clears settings. This policy is pending approval.

Use a self-hosted archive worker with a single active job and bounded chunk
processing. Validate a supported single-volume ZIP profile (STORE and DEFLATE)
and reject encryption, unsupported ZIP features, duplicate or unexpected paths,
directory/link entries, inconsistent headers, bad CRC and malformed/truncated
structure. Treat paths as logical keys. Read bounded slices and enumerate entries
incrementally. Reject a file above 262,144,000 bytes before parsing, stop above
10,000 entries, and reject declared totals above 524,288,000 bytes. Enforce that
same expanded ceiling on actual bytes (including the manifest), and enforce
each receipt's declared size and 10,485,760-byte limit while streaming. Abort
upstream on failure or cancellation. Require exact size and checksum matches,
strict manifest shape, unique IDs per record kind, supported MIME signatures,
valid domain fields and a bijection between listed receipts and ZIP entries.
Checksums verify integrity, while an edited but valid archive may be accepted.

Prepare verified receipt Blobs before opening the write transaction. Retain
Blob handles, avoid whole-archive ArrayBuffers, bound chunk concurrency to one
entry and release references on cancellation or completion. Peak memory still
includes prepared Blobs, parsed JSON and export output. Profile near-limit
fixtures on supported browsers before adoption, including a large manifest and
high expansion. Verify the decoder can cancel before it buffers unlimited
output. Reject the candidate if it fails these checks. [zip.js ZipReader](https://gildas-lormeau.github.io/zip.js/api/classes/ZipReader.html)

Read a consistent preview snapshot, including mutation token. Match by ID and
compare canonical fields and owned receipt sets (including verified digests
and metadata). Count new, identical, conflicting and replace removals. Finalize the
receipt conflict and DATA-02 counting contract in `engineering/contracts/`
before backup implementation starts. Resolve
conflicts at purchase-and-receipts scope, keeping the local group intact or
using the complete imported group. Surface receipt IDs colliding across different
owners in preview, including collisions with local-only purchases. Require
a globally consistent choice set before merge. Keeping local skips the
conflicting imported group and reports a kept-local conflict. An imported group
can claim a colliding ID only if the accepted choices remove the old receipt
without altering a group kept local. Where that is impossible, explain the
collision and offer keep local, cancel, or separately preview and confirm
replace. Preserve IDs and record no conflict history.

After confirmation open one read/write transaction over purchases, receipts
and settings. Recheck token and the plan's preconditions. For replace clear
purchase and receipt stores inside the same transaction as the inserts. For
merge apply selected group changes and verify ownership and key invariants.
No ZIP, hashing, external awaits or dialogs inside the transaction. Propagate
all write errors (including bulk failures) so rollback preserves all stores.
Report committed counts added, identical skipped, replaced and conflicts kept
local. A repeated identical merge adds nothing. [Dexie transaction lifetime](https://dexie.org/docs/Dexie/Dexie.transaction%28%29)

For export, obtain one consistent read snapshot, show the sensitivity notice
before generating the archive, precheck expanded size and entry count, and
count compressed output including final headers. Buffer the bounded final
output until ZIP finalization and all limits pass. Only then hand off a single
download and update the backup date. Browser download handoff is the
observable success boundary. If saving the reminder timestamp fails, explain
that the file was offered and the reminder could not be updated. Report which
limit prevented export, explain split backups are unavailable, and leave the
reminder unchanged on aborted export.

Storage estimates may guide the user but writes can still fail. Request
persistent storage when supported in a user-initiated storage action. Handle
denial, origin eviction, and browser profile differences in disclosures.
Show quota errors after rollback with a retry path and options to free space
or manage receipts. Maintain the first-purchase backup reminder baseline from
the earliest successful local insertion day (preserved across edits and
deletion while any purchases remain). Store that baseline in the settings
singleton and initialize it on the first successful import into an empty
library. Reset it in the same transaction when delete-all, purchase deletion
or a replace import leaves the library empty; a replace import into a nonempty
result resets it to the import day. Evaluate the 30-day threshold using
calendar days. [Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## 5. Offline behavior, security and deployment

Use Vite PWA's Workbox `generateSW` strategy with prompt-based registration.
Precache the shell and all required same-origin chunks, archive worker assets,
icons and styles. Include non-default asset types explicitly and check the
generated precache manifest. Serve the precached shell for app navigation and keep
personal data out of service-worker caches and URLs. Mark offline ready when
installation and precache complete. Prompt for update only when drafts and
operations can safely close. Account for multiple tabs before activating a
waiting worker. Coordinate tab readiness and reload on version change, keeping
updates waiting if any active tab is busy. If a tab does not acknowledge
within a bounded timeout, defer the update and offer it again later; never
force a reload or activation. Test mixed
versions, offline first-use after caching, update deferral and upgrade recovery.
[Prompt-based updates](https://vite-pwa-org.netlify.app/guide/prompt-for-update.html) · [Precache patterns](https://vite-pwa-org.netlify.app/guide/service-worker-precache)

Render imported strings as text. Use only validated Blob URLs for file
previews and escape calendar content. Restrict CSP to same-origin application
assets, permit Blob images for receipts, block object embedding and framing,
and disallow outgoing form actions and third-party connections. Exercise CSP
with the production worker and local downloads. Bundle assets and disable
hosting injections, analytics and third-party scripts. User data stays in the
origin unless the user exports it. Show local-storage, eviction, encryption
and lock disclosures per PRIV-03. Error categories include invalid field/file,
unsupported or oversized archive, stale state, quota, unavailable database,
unreadable file and unexpected failure. Use plain language and a recovery action.
Preserve drafts on failure, announce operation results, and keep personal data
out of diagnostic logs.

Propose GitHub Actions for pull-request checks and Netlify for deployment of
the Vite `dist/` build to a stable HTTPS origin. Use immutable caching for
hashed assets and revalidation for HTML and the worker. Deploy only reviewed
builds. Use separate preview origins with synthetic data. No backend, API,
function, form processing, credentials in the build or runtime LLM. Verify
hosting budget and configuration before activation. A hosting rollback may
serve code incompatible with a newer database schema. Prefer a compatible
forward fix and test code/data compatibility before rollback. [GitHub Actions Node CI](https://docs.github.com/en/actions/tutorials/build-and-test-code/nodejs) · [Netlify Vite deployment](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/) · [Netlify plans](https://www.netlify.com/pricing/)

## 6. Requirement verification plan

Use Vitest for deterministic rules and codecs, React Testing Library for
accessible component interactions, and Playwright for real transactions,
production-build offline behavior and journeys. Automated engines complement
release checks on current stable branded browsers. Retain synthetic fixtures
and record versions and measurements. [Vitest](https://vitest.dev/guide/) · [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/) · [Playwright browsers](https://playwright.dev/docs/browsers)

| Requirement IDs | Planned verification |
| --- | --- |
| PUR-01, PUR-02, PUR-03, PUR-04, PUR-05, PUR-06, PUR-07 | Form validation, exact currency precision and formatting, restart CRUD, cancel and cascading delete, future-date edit scope and reminders/history |
| RET-01, RET-02, RET-03, RET-04, RET-05 | Pure cases DX-01–DX-08, input precedence, start changes, no policy defaults, UTC/DST and local rollover tests |
| WAR-01, WAR-02 | Pure cases DX-09–DX-13 and DX-15, clamping, explicit precedence, persistence and purchase-status eligibility |
| RCT-01, RCT-02, RCT-03, RCT-04 | Browser camera/picker, signature and boundary fixtures, byte-for-byte restart retrieval, display/download metadata and confirmed removal |
| VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05, VIEW-06, VIEW-07 | Domain and UI fixtures for grouping, accent-insensitive search, combined filters, bidirectional missing-last sorting and currency gate, empty states and locale |
| CAL-01, CAL-02, CAL-03, CAL-04, CAL-05, CAL-06 | RFC fixtures including DX-14, escaping, UTF-8 folding, stable UIDs, disclosure and content checks. Scripted single and bulk imports in Apple Calendar and Google Calendar, record all-day dates and alarm support |
| DATA-01, DATA-02, DATA-03, DATA-04, DATA-05, DATA-06, DATA-07, DATA-08 | ZIP round trip across clocks, disclosure, malformed/boundary input fixtures, exact preview/summary counts, stale-tab and repeated imports, cascading collision choices, delete-all and fault-injected rollback. Contract fixtures for receipt collisions and counts |
| PRIV-01, PRIV-02, PRIV-03, PRIV-04 | J1–J8 with network inspection of every feature including service workers, disclosure/reset checks, 29/30-day transitions and calendar/aborted/successful backup cases. Baseline after replace import (empty and nonempty results), purchase deletion to empty and delete-all |
| NFR-01, NFR-02, NFR-03 | 320 px and desktop with long text, approved light reference, automated accessibility audit and recorded J1–J8 keyboard, Safari/VoiceOver and Firefox/NVDA checks. Record OS/tool versions and verify 200% zoom, focus, labels, announcements and reduced motion. Full AA audit required for conformance claim |
| NFR-04, NFR-05, NFR-06 | Production build offline after precache, reload, update and install where offered, deployment/network review, restart and device reboot plus migration and transaction failure cases |
| NFR-07 | Measure input-to-results latency at 1,000 metadata records and zero receipts, record reference device and browser against 200 ms target |
| NFR-08, NFR-09 | Check actionable errors throughout and run all functional criteria on stable Safari, Chrome, Firefox and Edge. Record versions and results |
| NFR-10 | Measure actual capacity using 10 MiB receipts across purchases until refused, per supported browser in a disposable profile |
| NFR-11 | Real bounded quota in Chromium via DevTools Protocol `Storage.overrideQuotaForOrigin`, with the bound recorded, for purchase save, receipt attach, merge and replace. Retain injected QuotaExceededError after an earlier write inside real IndexedDB transactions for cross-engine portability. Compare all stores before/after and verify actionable UI. Supplement with naturally exhausted storage in the capacity run |

Use the approved requirements' edge-case table as the implementation fixture
checklist. These are planned tests. TASK-008 validates the design's traceability.

## 7. Implementation sequence after approval

1. Initialize the application: build, type checks, unit tests and the
   domain/date rules. Not blocked on browser experiments.
2. Run browser-specific archive, storage and PWA experiments within the
   implementation task that adopts each component. Record results and approve
   contracts, package versions and any revised proposals before adoption.
3. Implement storage, purchase CRUD, search, overview and warranty views.
4. Implement receipt validation, storage and quota errors.
5. Add calendar export, backup and restore, deletion and disclosures.
6. Complete PWA installation and updates, browser/accessibility/capacity tests,
   CI and static deployment. Verify the production release against the matrix.
