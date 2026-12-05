# Purchase domain and storage contract

[Architecture sections 1–3](../specifications/ARCHITECTURE.md) govern this slice.

- [Domain](../../src/domain/purchases.ts) accepts form strings through
  `validatePurchase(draft, today, originalDate?)`. It returns normalized fields
  or errors keyed by input. Empty optional fields are absent or undefined.
  Stored dates are Gregorian YYYY-MM-DD strings and price minor units are
  canonical nonnegative decimal integer strings. Currency precision comes
  from [SIX List One, 2026-09-17](../../src/domain/currencies.ts).
- [Date helpers](../../src/domain/dates.ts) accept canonical dates for
  arithmetic. Addition returns undefined beyond the supported range.
  `purchaseView` derives dates, differences and eligible statuses against an
  explicit local day. `filterPurchases` combines search and filters and
  returns a sorted array.
- [Dexie adapter](../../src/storage/purchases.ts) opens the origin-local
  `returnwindow` database at schema version 1. Its `purchases`, `receipts`
  and `settings` stores follow the approved keys. `remove` cascades to the
  purchase's receipts in the same transaction; receipt operations are in the
  [receipt contract](receipts.md).
- Callers pass validated fields. `snapshot` reads committed purchases and
  the library mutation token in one transaction and can be observed with
  Dexie `liveQuery`. `add` generates a UUID and saves Open status with a
  first-purchase date for the current nonempty library. `update` and
  `remove` take the snapshot token and reject stale or missing records with
  `PurchaseConflict`. Writes update the token atomically with their changes.
  Removing the last purchase clears the first-purchase date.
