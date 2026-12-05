# ReturnWindow — Product Specification

Status — Product decisions OD-01 to OD-30 **approved by the human on
2026-12-03** and OD-31 to OD-32 on 2026-12-04 (OD-19 to OD-32 resolve
independent review findings). OD-33 is a human-approved scope change on
2026-12-04 ([ADR-003](../decisions/ADR-003.md)).
Specification **approved** 2026-12-04: focused independent re-review returned
**PASS** (TASK-007).
Testable requirements live in [REQUIREMENTS.md](REQUIREMENTS.md).

## 1. Problem

People miss return deadlines and warranty coverage because the facts they need
(purchase date, retailer terms, receipt) are scattered across inboxes, paper and
retailer accounts. Existing trackers often require an account, upload receipts
to a server or guess retailer policies that may be wrong.

ReturnWindow is a free, privacy-focused app that keeps purchases, receipts,
return deadlines and warranties on the user's own device, using only dates the
user enters.

## 2. Target users

| User | Need |
| --- | --- |
| Everyday shopper | Know which items can still be returned and by when. |
| Online buyer with frequent returns | See many overlapping deadlines at once. |
| Owner of durable goods | Find the receipt and warranty end date when something fails. |
| Privacy-conscious user | Track purchases without an account or cloud upload. |

All users are assumed to use a phone first, and sometimes a desktop browser.

## 3. Product principles

1. **Local-first.** Data stays on the device unless the user exports it.
2. **No account.** Every feature works without sign-up.
3. **User-stated facts only.** No retailer policy is inferred or pre-filled.
4. **Free to run.** No paid runtime services and no runtime LLM.
5. **Clear and accessible.** Mobile-first, light visual design, plain language.
6. **Honest about protection.** The app does not encrypt data or lock itself;
   it says so and relies on browser and device security (OD-18).

## 4. User journeys

- **J1 Record a purchase.** After buying, the user enters the item name,
  purchase date and, optionally, retailer, price with currency, delivery date,
  notes, a return period or exact deadline and a warranty, and attaches up to
  five receipt images or PDFs.
- **J2 Check what is due.** The user opens the app and sees upcoming return
  deadlines and expiring warranties, each ordered by date, separated from
  expired windows (OD-25).
- **J3 Return an item.** The user searches for the purchase, opens the stored
  receipt to show the retailer, then marks the purchase returned. The purchase
  stays in history (search and the Returned filter) but leaves active
  reminders (OD-25).
- **J4 Keep an item.** The user marks a purchase kept; its return reminders
  stop and its warranty stays tracked.
- **J5 Claim a warranty.** The user filters by warranty status (active,
  expiring soon or expired), opens the purchase and retrieves the receipt (OD-25).
- **J6 Set reminders.** After a notice that item and retailer names are
  included and that ReturnWindow never updates or removes events already
  imported into a calendar, the user exports one purchase's or all valid
  deadlines as a calendar file and imports it into their own calendar app (OD-26, OD-32).
- **J7 Back up or move devices.** After reading a sensitivity notice, the user
  exports a backup archive and later imports it, choosing merge or replace
  after a preview. Invalid or oversized archives are rejected, and any failure
  leaves existing data unchanged (OD-19 to OD-22). An export that would exceed
  the archive limits is stopped with an explanation (OD-30).
- **J8 First launch.** The user reads a disclosure explaining local storage,
  the lack of an account, the risk of data loss and the reliance on browser
  and device security.

## 5. MVP scope

**In scope:** installable offline web app (PWA); purchase create, edit and
delete; item name, purchase date, retailer, price and currency, delivery date
and notes; purchase status (open, returned, kept); return period or explicit
deadline; one warranty per purchase; local receipt attachments; upcoming and
expired views; search, sort and filter; iCalendar export; versioned backup
export and import; privacy, storage and security disclosures; backup reminder;
accessible, mobile-first, light-theme UI in English.

**Out of scope:** native or app-store builds; accounts, sync or cloud backup;
retailer policy databases or suggested return periods; receipt OCR or email
parsing; any LLM feature; currency conversion or cross-currency totals; push or
email notifications; direct calendar account integration; sharing; analytics or
telemetry; monetization; order numbers; multiple warranties per purchase; HEIC
receipts; undo after deletion; persistent conflict-resolution history;
multi-archive backups; backup or at-rest encryption; app lock; dark
theme; languages other than English.

## 6. Approved product decisions

Approved by the human on 2026-12-03 (OD-31 to OD-33 on 2026-12-04). IDs are stable and cited by requirements.

| ID | Topic | Decision |
| --- | --- | --- |
| OD-01 | Delivery form | Installable offline progressive web app (PWA). |
| OD-02 | Extra fields | Item name, notes and optional delivery date. |
| OD-03 | Required fields | Item name and purchase date required. Future purchase dates rejected (scope refined by OD-31). Currency required when a price is entered. |
| OD-04 | Deadline rule | Purchase date is day zero by default; an explicitly selected delivery date is the alternative start. An explicit return deadline overrides a duration. The deadline is inclusive (last valid day). |
| OD-05 | Due-soon thresholds | Returns 7 days; warranties 30 days. |
| OD-06 | Warranty | One per purchase, entered as an end date or a duration in months. |
| OD-07 | Purchase status | Open, returned, kept. Kept keeps active warranty tracking. Returned keeps history but leaves all active reminder lists. |
| OD-08 | Receipts | JPEG, PNG, WebP and PDF; at most 10 MB each and five per purchase. HEIC deferred. |
| OD-09 | Calendar | iCalendar export per purchase and in bulk; alarms 3 days and 1 day before each deadline; deadlines falling today are included. |
| OD-10 | Backup format | Versioned archive with data and receipts. No encryption in MVP; sensitivity disclosed before export. |
| OD-11 | Import | Merge or replace, chosen after a preview and confirmation. Identical records skipped; conflicting IDs handled explicitly; existing data preserved on failure. |
| OD-12 | Deletion | Confirmation dialog; no undo. |
| OD-13 | Locale | English UI; locale-aware date and number formatting; currency selected explicitly when a price is entered. |
| OD-14 | Accessibility | Target WCAG 2.2 level AA. |
| OD-15 | Support and scale | Modern Safari, Chrome, Firefox and Edge. 1,000 purchase metadata records, tested separately from receipt capacity. Search and filtering within 200 ms on a documented reference device. Calendar files verified in Apple Calendar and Google Calendar. |
| OD-16 | Data-loss safeguards | Storage disclosure on first launch; backup reminder after 30 days without a backup export. |
| OD-17 | Theme | Light theme only. |
| OD-18 | Protection | No application-level encryption or app lock in MVP; reliance on browser and device security disclosed. |
| OD-19 | Archive validation | Refines OD-11. Archives with duplicate record IDs, invalid receipt references or an unsupported format are rejected before any existing data is modified. |
| OD-20 | Archive limits | Imported archives are limited to 250 MiB compressed, 500 MiB expanded and 10,000 entries. These are initial MVP safety limits, not a guaranteed storage capacity. |
| OD-21 | Import failure safety | Refines OD-11. Merge and replace both preserve existing purchases, receipts and settings if validation, a storage quota or any import step fails. |
| OD-22 | Repeated imports | Refines OD-11. Repeated imports never create duplicate records and may present unresolved conflicts again. Keeping a local record preserves existing data and is reported as a conflict. Persistent conflict-resolution history is outside MVP scope. |
| OD-23 | Deadline start bound | Refines OD-04. An explicit return deadline cannot precede the selected return-window start date, including a delivery date. |
| OD-24 | Warranty precedence | Refines OD-06. When both a duration and an explicit end date are supplied, the explicit end date takes precedence. |
| OD-25 | Warranty views | Refines OD-07. An expired-warranty filter is provided; upcoming warranties are ordered by end date. Kept purchases retain warranty tracking; Returned purchases remain in history but are excluded from active reminders. |
| OD-26 | Calendar disclosure | Refines OD-09. Before calendar export, the user is told that item and retailer names are included and that previously imported events are not removed or updated when purchase status or dates change (see OD-32). |
| OD-27 | Accessibility checks | Refines OD-14. Reproducible checks use Safari with VoiceOver and Firefox with NVDA, alongside keyboard and automated checks. |
| OD-28 | Price sorting | Refines OD-13. Price sorting is enabled only when a single currency is selected. No currency conversion. |
| OD-29 | Quota testing | Refines OD-15. Storage-quota failure is tested with bounded fixtures, separately from metadata performance and receipt capacity measurements. |
| OD-30 | Export limits | Refines OD-10 and OD-20. Full backup exports must meet the import size, entry-count and format limits. An export exceeding them is aborted safely with an explanation; data and receipts are never silently omitted. Multi-archive backups are deferred. |
| OD-31 | Future-date scope | Refines OD-03, OD-11 and OD-19. Future-date validation applies to manually created purchases and manual changes to a purchase date, judged against the device's current local date. Backup imports preserve otherwise valid stored calendar dates regardless of the importing device's current local date, for backup portability. |
| OD-32 | Imported calendar events | Refines OD-09 and OD-26. ReturnWindow never automatically updates or removes calendar events previously imported into an external calendar. Re-exported events keep stable UIDs; whether an external calendar application updates or duplicates them depends on that application. |
| OD-33 | PDF receipts | Refines OD-08. Human-approved scope change: ReturnWindow is a receipt manager, not a PDF validator. Accepted PDFs are opaque attachments, stored byte-for-byte and download-only. Only type, signature, size and count limits are enforced, and obviously invalid or incomplete PDF signatures are refused. The user is told that PDF readability, structural integrity and safety are not fully verified ([ADR-003](../decisions/ADR-003.md)). |
