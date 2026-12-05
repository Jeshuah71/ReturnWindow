# Receipt files and storage contract

[Architecture section 2](../specifications/ARCHITECTURE.md) and RCT-01 to
RCT-04 govern this slice. [TASK-010](../tasks/TASK-010.md) introduced it.

- [File module](../../src/receipts/files.ts) `prepareReceipt(file)` refuses
  files over 10,485,760 bytes or empty before reading, identifies JPEG, PNG,
  WebP and PDF by leading bytes only, and returns the original name (or
  `receipt.<ext>` when empty), verified MIME type, byte size, lowercase hex
  SHA-256 and a Blob of the original bytes. Refusals carry a plain-language
  message naming the limit. Validation and hashing finish before any write.
- PDFs are opaque attachments (OD-33, [ADR-003](../decisions/ADR-003.md)).
  `hasCompletePdfSignature(bytes)` reads at most the first 8 and last 1,024
  bytes and requires a versioned `%PDF-d.d` header and a `%%EOF` marker in
  that tail; otherwise the PDF is refused as incomplete or damaged (EC-11).
  Nothing else is parsed, rendered or verified; the receipt dialog discloses
  that PDF readability, structural integrity and safety are not checked.
  Image validation is unchanged. A rejected SHA-256 digest is returned as a
  plain-language refusal; the dialog always clears its busy state (NFR-08).
- `safeDownloadName(name, type)` strips path, control and reserved characters
  and appends the verified extension when the name lacks a matching one.
  `downloadBlob` revokes its temporary URL after handoff. Image previews use
  Blob URLs revoked on close; PDFs are downloaded, never embedded.
- [Dexie adapter](../../src/storage/purchases.ts) stores receipts in the
  existing schema version 1 `receipts` store as `{ id, purchaseId, name,
  type, size, sha256, blob }`. `listReceipts(purchaseId)` returns them ordered
  by name then ID. `attachReceipt(purchaseId, prepared)` checks owner
  existence (`PurchaseConflict`) and the five-receipt limit
  (`ReceiptLimitReached`) inside its write transaction. `removeReceipt(id)`
  rejects a missing receipt with `PurchaseConflict`. Both update the library
  mutation token atomically; any failure, including quota, stores nothing.
