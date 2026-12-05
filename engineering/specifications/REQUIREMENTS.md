# ReturnWindow — MVP Requirements

Status — Decisions OD-01 to OD-30 **approved by the human on 2026-12-03**;
OD-31 to OD-33 on 2026-12-04 (OD-33: human-approved PDF scope change,
[ADR-003](../decisions/ADR-003.md), revising RCT-02 and EC-11).
Requirements **approved** 2026-12-04: focused independent re-review returned
**PASS** (TASK-007).
Context, scope and the approved decisions (OD-xx) are in [PRODUCT.md](PRODUCT.md).

## Conventions

- IDs are stable; retired IDs are not reused. Format: `AREA-NN`. Date
  arithmetic examples use `DX-NN`; edge cases use `EC-NN`.
- "Today" is the device's local calendar date. All dates are calendar dates
  without times, so deadlines do not shift across time zones or daylight saving.
- "Days remaining" = deadline (or warranty end) − today, in whole calendar days.
- "Active reminder lists" are the home view (VIEW-01) and calendar exports
  (CAL-01).
- "Confirmation" means a dialog that names the item(s) affected and offers
  confirm and cancel; there is no undo (OD-12).
- Each acceptance criterion (AC) must be verifiable by an automated or
  scripted manual test.

## 1. Functional requirements

### Purchases (PUR)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| PUR-01 | Create a purchase with item name, purchase date, retailer, price, currency, delivery date and notes (OD-02). | Saving a valid form adds exactly one purchase, which persists after app restart. A missing item name or purchase date, or a purchase date after the device's current local date, blocks saving with a field-level error (OD-03). The future-date rule applies only to manual creation and manual changes to the purchase date (PUR-02); backup imports follow DATA-03 (OD-31). Only item name and purchase date are required. |
| PUR-02 | Edit any field of a purchase, including its status. | Saved changes appear in all views and after restart; cancelling leaves the record unchanged. Edits are validated as in PUR-01, PUR-04, PUR-07 and RET-01; the future-date check applies only when the purchase date itself is changed, so editing other fields of a purchase whose stored date is after today is not blocked (OD-31). |
| PUR-03 | Delete a purchase with its receipts. | After confirmation, the purchase and its receipts are no longer retrievable; cancelling keeps both. |
| PUR-04 | Validate price and currency. | Price is optional. When entered, it accepts zero or a positive amount up to the currency's minor-unit precision; negative or non-numeric input is rejected; and saving is blocked until the user explicitly selects an ISO 4217 currency. No currency is pre-selected (OD-13). |
| PUR-05 | Display price in its own currency only. | No conversion or cross-currency total is shown anywhere. |
| PUR-06 | Track purchase status (OD-07). | New purchases are Open. The user can set Open, Returned or Kept. Returned purchases remain viewable as history, findable through search and the Returned status filter, and exportable in backups, but are excluded from all active reminder lists. Kept purchases are excluded from return reminders and keep warranty tracking, including warranty filters and calendar export (OD-25). |
| PUR-07 | Record an optional delivery date. | A delivery date before the purchase date is rejected with a field-level error. |

### Return windows (RET)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| RET-01 | Set a return period in whole days or an explicit deadline date. | Period accepts integers 0–3650. An explicit deadline accepts any valid date not before the selected return-window start date (RET-05: the purchase date, or the delivery date when delivery is selected), including past dates; an earlier date is rejected with a field-level error (OD-23). If both a period and a deadline are entered, the explicit deadline is used (OD-04). |
| RET-02 | Compute the effective return deadline (OD-04). | Deadline = start date + period days, where the start date is day zero and the deadline is the last valid day. The start date is the purchase date unless the user explicitly selects the delivery date. Results match DX-01 to DX-07. |
| RET-03 | Never assume a retailer policy. | With no period or deadline entered, the return status is "Not set". No field is pre-filled from the retailer name or any other source. |
| RET-04 | Classify each Open purchase's return status (OD-05). | Not set; Open (days remaining > 7); Due soon (1–7); Last day (0); Expired (< 0). Returned and Kept purchases show their purchase status instead. Results match DX-08. Status updates when the local date changes, without user action. |
| RET-05 | Select the return start date. | The user can choose purchase date (default) or delivery date. Selecting delivery date while no delivery date is entered blocks saving with a field-level error. Changing the start selection or the delivery date revalidates any explicit deadline per RET-01. |

### Warranties (WAR)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| WAR-01 | Record one warranty per purchase as an end date or a duration in months (OD-06). | Duration accepts integers 1–600 and counts from the purchase date: add the months and, if that day does not exist, use the last day of the month. An end date before the purchase date is rejected. If both a duration and an end date are entered, the explicit end date is used (OD-24). The end date is the last day of coverage. Results match DX-09 to DX-12 and DX-15 and persist. |
| WAR-02 | Classify warranty status (OD-05). | Not set; Active (days remaining > 30); Expiring soon (0–30); Expired (< 0). Applies to Open and Kept purchases; Returned purchases show no warranty status in active reminder lists. Results match DX-13. |

### Receipts (RCT)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| RCT-01 | Attach receipts from the camera or file picker, stored on the device only. | An accepted file is retrievable byte-for-byte after restart. No network request carries receipt content. |
| RCT-02 | View and download a stored receipt. | Images display in-app; PDFs are download-only and never opened or embedded in-app (OD-33); the original filename, type and bytes are preserved. |
| RCT-03 | Remove a single receipt. | After confirmation the receipt is no longer retrievable; the purchase remains. |
| RCT-04 | Enforce receipt limits (OD-08). | Accepted types are JPEG, PNG, WebP and PDF, identified by file content, not extension alone. A file over 10 MB (10,485,760 bytes), of another type (including HEIC), or beyond the fifth receipt on a purchase is refused with a message naming the limit; existing data is unchanged. |

### Overview, search, sort and filter (VIEW)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| VIEW-01 | Show upcoming deadlines. | The home view lists Open purchases' Last day and Due soon returns, then Open returns, ordered by deadline ascending; Expiring soon warranties of Open and Kept purchases appear in their own section, ordered by warranty end date ascending (OD-25). Returned purchases never appear. |
| VIEW-02 | Show expired return windows separately. | Expired returns appear only in a distinct, labelled section or filter, never mixed with open ones. |
| VIEW-03 | Search purchases. | Case- and accent-insensitive substring search on item name, retailer and notes returns exactly the matching purchases, of any status. |
| VIEW-04 | Sort purchases. | Sorting by purchase date, return deadline, warranty end, price or retailer orders correctly in both directions; items with no value sort last. Price sorting is available only while the currency filter (VIEW-05) selects exactly one currency; otherwise it is unavailable and the user is told to select one currency. No conversion is performed (OD-28, PUR-05). |
| VIEW-05 | Filter purchases. | Filters by purchase status, return status, warranty status, retailer and currency combine with AND and with search; clearing them restores the full list. The warranty status filter offers Not set, Active, Expiring soon and Expired (WAR-02, OD-25). |
| VIEW-06 | Empty and no-result states. | With no purchases, a prompt to add one is shown; with no matches, a message and a clear-filters action are shown. |
| VIEW-07 | Locale-aware formatting (OD-13). | UI text is English. Dates, numbers and prices are formatted using the device locale; changing the locale changes formatting, not stored values. |

### Calendar export (CAL)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| CAL-01 | Export reminders as an iCalendar (RFC 5545) file, for one purchase or in bulk (OD-09). | Each exported deadline is one all-day event on the deadline date with two display alarms, 3 days and 1 day before. Exported deadlines are return deadlines of Open purchases and warranty end dates of Open and Kept purchases. |
| CAL-02 | Keep event identifiers stable. | Each event's UID is derived only from the purchase ID and deadline type, so re-exports produce the same UID after any edit. ReturnWindow never automatically updates or removes previously imported events; whether an external calendar application updates or duplicates a re-imported event depends on that application, and no deduplication is guaranteed (OD-32). |
| CAL-03 | Export only valid deadlines. | Deadlines with days remaining ≥ 0 are included, so a deadline falling today is exported (DX-14). Expired or unset deadlines and Returned purchases are excluded. If none remain, the user is told and no file is produced. |
| CAL-04 | Limit event content. | Events contain the item name, retailer and deadline type only; no price, notes or receipt data. |
| CAL-05 | Verify calendar compatibility (OD-15). | A bulk and a single-purchase export import without errors into Apple Calendar and Google Calendar, showing the correct all-day dates and alarms where the calendar supports imported alarms. Results are recorded as test evidence. |
| CAL-06 | Disclose calendar export content and limits (OD-26). | Before each calendar export, the user is told that item names and retailer names will be included in the file, and that ReturnWindow never updates or removes events already imported into a calendar when a purchase's status or dates change, nor when it is deleted (OD-32). No file is produced unless the user continues; cancelling exports nothing. |

### Backup export and import (DATA)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| DATA-01 | Export a backup archive (OD-10). | The archive contains a format version, every purchase with all fields and status, and every receipt with its filename, type, size and checksum. Exporting then importing into an empty app yields identical data, including stored calendar dates, regardless of the importing device's current local date (OD-31). The archive is not encrypted. The archive meets the DATA-08 limits and a supported format version; if the full backup would exceed a limit, the export is aborted, no file or partial archive is produced, no purchase or receipt is omitted, and the user is told which limit was exceeded and that split (multi-archive) backups are not available (OD-30). An aborted export does not count as a successful backup export (PRIV-04). |
| DATA-02 | Import a backup by merge or replace (OD-11). | Before any change, a preview shows counts to add, identical (skipped), conflicting and, for replace, existing records to be removed. Nothing changes until the user confirms. Merge adds new records and skips records whose ID and content match. Records are matched by ID, so no import, including a repeated one, stores two records with the same ID (OD-22). A summary afterwards reports counts added, skipped (identical), replaced (imported version used) and conflicts kept local. |
| DATA-03 | Validate archives before changing data. | Unsupported format versions, malformed or truncated structure, duplicate purchase or receipt IDs within the archive, receipt references to purchases or files that are absent, missing or extra receipt files, receipt size or checksum mismatches, invalid field values or receipts outside PUR, RET, WAR and RCT rules (except the PUR-01 future-date rule, which does not apply to imports) are rejected with a clear message before any existing data is modified (OD-19). Imported text is treated as data, never executed or rendered as markup. An otherwise valid purchase date later than the importing device's current local date is accepted and stored unchanged (OD-31). Validation detects accidental corruption and malformed input; it does not claim to detect deliberate modification of a structurally valid archive. |
| DATA-04 | Delete all data. | After confirmation, all purchases, receipts and settings are removed from the device. |
| DATA-05 | Disclose backup sensitivity. | Before each export, the user is told the archive is unencrypted and contains personal data and receipts, and must confirm to continue. |
| DATA-06 | Handle conflicting IDs explicitly. | A record whose ID exists locally with different content is listed in the preview as a conflict. Merge cannot proceed until the user chooses keep existing or use imported for the conflicts. Keep existing leaves the local record and its receipts unchanged, and the summary counts it as a conflict kept local, not as skipped or identical. Re-importing the same archive may list it as a conflict again; no record is duplicated and no conflict-resolution history is kept (OD-22). |
| DATA-07 | Make import all-or-nothing. | For both merge and replace, if validation, a storage write or quota error, or any other import step fails, all existing purchases, receipts and settings are unchanged and the user is told the import failed (OD-21). Verified with bounded quota-failure fixtures (NFR-11). |
| DATA-08 | Enforce archive safety limits (OD-20). | An archive larger than 250 MiB (262,144,000 bytes) compressed, whose content would exceed 500 MiB (524,288,000 bytes) expanded, or with more than 10,000 entries is rejected with a message naming the limit, before any existing data is modified. These are initial MVP safety limits; they do not guarantee that an archive within them can be stored (see NFR-10). Exports are held to the same limits (DATA-01). |

### Privacy and safeguards (PRIV)

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| PRIV-01 | Require no account. | Every feature is usable without sign-up or sign-in. |
| PRIV-02 | Transmit no user data. | During a scripted session covering every feature, network monitoring records no request containing user data, and no analytics or third-party requests. |
| PRIV-03 | Disclose data handling (OD-16, OD-18). | A disclosure shown on first launch, and reachable from the main menu, states that data is stored only in this browser on this device, that nothing is uploaded, how to export and delete it, that clearing browser or device data can lose it, and that the app has no encryption or lock and relies on browser and device security. |
| PRIV-04 | Remind the user to back up (OD-16). | When at least one purchase exists and 30 or more days have passed since the last successful backup export (or since the first purchase, if never exported), a non-blocking reminder with an export action appears on the home view. A successful backup export removes it; calendar export does not. |

## 2. Non-functional requirements

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| NFR-01 | Mobile-first responsive layout. | All screens work at 320 CSS px width without horizontal scrolling, and scale to desktop widths. |
| NFR-02 | Clean light visual design (OD-17). | Only a light theme is provided. Text meets the contrast ratios of the NFR-03 target; layouts follow an approved design reference (to be produced). |
| NFR-03 | Accessibility target: WCAG 2.2 level AA (OD-14). | Automated audit reports no violations, and manual checks confirm keyboard operation, visible focus, labelled controls, screen-reader announcement of status changes, status not conveyed by colour alone, 200% zoom and reduced-motion support. Manual checks follow a recorded checklist covering journeys J1–J8 and are performed with keyboard only, with Safari and VoiceOver, and with Firefox and NVDA; operating system, browser and screen-reader versions are recorded so the checks can be repeated (OD-27). Passing these checks is evidence toward the target, not a conformance claim; the product claims WCAG 2.2 AA conformance only after a recorded full audit against all AA success criteria. |
| NFR-04 | Installable offline web app (OD-01). | After first load, every feature works with the network disabled. The app is installable in supported browsers that offer web app installation and fully usable in the browser where they do not. |
| NFR-05 | No paid runtime services or runtime LLM. | The running app depends on no paid service and makes no LLM call; verified by architecture review and PRIV-02 monitoring. |
| NFR-06 | Durable local storage and safe writes. | Data survives app restart and device reboot. Every save is all-or-nothing: if a write fails, including on quota exhaustion, an NFR-08 message is shown, the attempted change is not partially stored and all previously saved records, receipts and settings remain intact. Verified with bounded quota-failure fixtures (NFR-11). |
| NFR-07 | Metadata performance (OD-15). | With 1,000 purchases and no receipts on the documented reference device, search and filter results appear within 200 ms of input. The device, browser version and measurements are recorded as test evidence. |
| NFR-08 | Plain-language errors. | Every error message states what happened and what the user can do. |
| NFR-09 | Browser support (OD-15). | Every functional requirement passes on the current stable releases of Safari, Chrome, Firefox and Edge at test time; tested versions are recorded. |
| NFR-10 | Receipt capacity testing (OD-15). | Separately from NFR-07 and NFR-11, a measurement adds maximum-size receipts until storage refuses a write and records the capacity reached per supported browser. No minimum capacity is guaranteed. |
| NFR-11 | Bounded quota-failure testing (OD-29). | Separately from NFR-07 and NFR-10, test fixtures with a bounded, documented storage quota deterministically trigger quota failure during a purchase save, a receipt attach, and a merge and a replace import, and confirm NFR-06 and DATA-07 behaviour. The fixture bound is recorded with the evidence. |

## 3. Date arithmetic examples

Return deadlines (RET-02, start date is day zero, deadline inclusive):

| ID | Start date | Rule | Deadline |
| --- | --- | --- | --- |
| DX-01 | Purchase 2026-03-10 | 0 days | 2026-03-10 |
| DX-02 | Purchase 2026-03-10 | 30 days | 2026-04-09 |
| DX-03 | Purchase 2026-01-31 | 30 days (non-leap February) | 2026-03-02 |
| DX-04 | Purchase 2028-01-31 | 30 days (leap February) | 2028-03-01 |
| DX-05 | Purchase 2026-12-15 | 30 days (year end) | 2027-01-14 |
| DX-06 | Purchase 2026-11-20, delivery 2026-11-25 selected | 14 days | 2026-12-09 |
| DX-07 | Purchase 2026-11-20 | 30 days and explicit deadline 2026-12-01 | 2026-12-01 |

DX-08 — return status for deadline 2026-03-20 (RET-04): today 2026-03-12 →
Open (8 days); 2026-03-13 → Due soon (7); 2026-03-19 → Due soon (1);
2026-03-20 → Last day (0); 2026-03-21 → Expired.

Warranty end dates (WAR-01, months counted from the purchase date):

| ID | Purchase date | Duration | End date |
| --- | --- | --- | --- |
| DX-09 | 2026-01-31 | 1 month | 2026-02-28 |
| DX-10 | 2028-01-31 | 1 month | 2028-02-29 |
| DX-11 | 2028-02-29 | 12 months | 2029-02-28 |
| DX-12 | 2026-08-31 | 6 months | 2027-02-28 |

DX-13 — warranty status for end date 2027-06-30 (WAR-02): today 2027-05-30 →
Active (31 days); 2027-05-31 → Expiring soon (30); 2027-06-30 → Expiring soon
(0); 2027-07-01 → Expired.

DX-14 — calendar inclusion (CAL-03) with today 2026-03-20: a deadline of
2026-03-20 is exported; 2026-03-19 is not.

DX-15 — warranty precedence (WAR-01): purchase 2026-01-31 with 12 months and
end date 2027-06-30 → end date 2027-06-30.

## 4. Edge cases

| ID | Case | Expected behaviour | Requirement |
| --- | --- | --- | --- |
| EC-01 | Purchase date after the device's current local date, entered on creation or by changing the purchase date. | Rejected with a field-level error. Not applied to backup imports (EC-33). | PUR-01, PUR-02 |
| EC-02 | Return period of 0 days. | Deadline equals the start date (DX-01). | RET-02 |
| EC-03 | Explicit deadline before the selected start date (purchase or delivery date). | Rejected with a field-level error. | RET-01, RET-05 |
| EC-04 | Period or duration crossing month end, year end or 29 Feb. | Calendar-correct date (DX-03 to DX-05, DX-09 to DX-12). | RET-02, WAR-01 |
| EC-05 | Device date or time zone changes. | Statuses recalculate from the new local date; stored dates do not shift. | RET-04, WAR-02 |
| EC-06 | Purchase edited after calendar export. | ReturnWindow does not change previously imported events. Re-export uses the same UIDs; whether the calendar application updates or duplicates the event depends on that application. | CAL-02, CAL-06 |
| EC-07 | Storage full or quota exceeded during a save or receipt attach. | Save fails with NFR-08 message; nothing partial is stored; existing data intact. | NFR-06, NFR-11 |
| EC-08 | Browser storage cleared or evicted. | Covered by disclosure and backup reminders. | PRIV-03, PRIV-04 |
| EC-09 | Same archive imported twice by merge. | Second import adds nothing and creates no duplicates; identical records are counted as skipped, and records kept local in the first import may be listed and counted as conflicts again; local data is unchanged. | DATA-02, DATA-06 |
| EC-10 | Duplicate-looking purchases entered manually. | Allowed; no automatic merging. | PUR-01 |
| EC-11 | Receipt with misleading extension, HEIC or corrupt content. | Type is identified by content signature; unsupported types are refused. Images that fail to decode are shown as unreadable. A PDF without a versioned `%PDF-d.d` header or a final `%%EOF` marker is refused as incomplete; any other PDF is accepted as an opaque attachment, stored unchanged and offered for download only. The user is told PDF readability, structural integrity and safety are not fully verified (OD-33). Receipt content is never executed. | RCT-02, RCT-04 |
| EC-12 | Very long text or non-Latin characters in fields. | Stored and searched correctly; layout does not overflow. | VIEW-03, NFR-01 |
| EC-13 | Same item name with different currencies. | Shown separately; never summed or converted. | PUR-05, VIEW-04 |
| EC-14 | Price entered without a currency. | Saving blocked until a currency is selected. | PUR-04 |
| EC-15 | Delivery date selected as start, then the delivery date is cleared. | Saving blocked with a field-level error. | RET-05 |
| EC-16 | Deadline is today at export time. | Event exported; alarms dated before today may not fire. | CAL-03 |
| EC-17 | Purchase marked Returned, then set back to Open. | It reappears in active reminder lists per its deadlines. | PUR-06 |
| EC-18 | Kept purchase with an expiring warranty. | No return reminder; warranty appears as Expiring soon and is exported. | PUR-06, WAR-02, CAL-01 |
| EC-19 | Archive with an imported ID matching a different local record. | Shown as a conflict; user must choose before merging. | DATA-06 |
| EC-20 | Storage quota reached mid-import, by merge or replace. | Import rolled back; existing purchases, receipts and settings unchanged. | DATA-07, NFR-11 |
| EC-21 | Archive edited by hand but structurally valid. | May be accepted; validation does not detect deliberate edits. | DATA-03 |
| EC-22 | Sixth receipt on one purchase. | Refused with a message naming the five-receipt limit. | RCT-04 |
| EC-23 | Archive with two records sharing one ID. | Rejected before any data changes. | DATA-03 |
| EC-24 | Archive receipt referencing a purchase or file absent from the archive. | Rejected before any data changes. | DATA-03 |
| EC-25 | Archive over 250 MiB compressed, over 500 MiB expanded or with more than 10,000 entries. | Rejected with a message naming the limit; existing data unchanged. | DATA-08 |
| EC-26 | Replace import fails after confirmation. | Existing purchases, receipts and settings unchanged; nothing removed. | DATA-07 |
| EC-27 | Delivery date selected as start; explicit deadline after purchase date but before delivery date. | Rejected with a field-level error. | RET-01, RET-05 |
| EC-28 | Both warranty duration and end date entered. | End date used (DX-15). | WAR-01 |
| EC-29 | Price sort requested with zero or several currencies selected. | Price sort unavailable; user told to select one currency. | VIEW-04 |
| EC-30 | Purchase marked Returned after its events were imported into a calendar. | Imported events remain until removed by the user, as disclosed before export; re-exports exclude it. | CAL-06, CAL-03 |
| EC-31 | Kept purchase whose warranty has expired. | Shown under the Expired warranty filter; not exported to calendar. | VIEW-05, CAL-03 |
| EC-32 | Full backup export would exceed 250 MiB compressed, 500 MiB expanded or 10,000 entries. | Export aborted with an explanation; no file produced; nothing omitted; existing data unchanged; backup reminder not cleared. | DATA-01, DATA-08, PRIV-04 |
| EC-33 | Backup imported on a device whose current local date is earlier than a stored purchase date (for example, across time zones or with a wrong clock). | Accepted; stored dates preserved unchanged; the future-date rule applies only if the user later changes that purchase date. | DATA-01, DATA-03, PUR-02 |
