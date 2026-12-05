# Backup wire format and restore contract

[Architecture §4](../specifications/ARCHITECTURE.md) and DATA-01–03, DATA-05–08 and PRIV-04 govern this feature.

Version 1 uses `manifest.json` with `format: "returnwindow"`, `version: 1`, `purchases` and `receipts`. Receipt metadata uses stored fields excluding the Blob; bytes live under `receipts/<id>`. The ZIP profile uses single-volume STORE or DEFLATE without encryption, Zip64, comments or directory entries. Local records must exactly cover the region before the central directory. Metadata range reads are capped at 2 MiB. The approved settings policy keeps all current settings device-local. Restore never imports a mutation token or reminder date.

The unit of comparison and counting is one purchase and its complete receipt set. Compare canonical purchase fields and receipt IDs, owners, names, types, sizes and digests. Receipt order is immaterial. A new purchase claiming a receipt ID from a different local owner is a conflict. A matching purchase with differences in fields or receipts is also a conflict.

Merge treats each group as one decision. Keep existing skips the entire incoming group and counts one kept-local conflict even if the incoming purchase ID is new. Use imported replaces the entire matching local group or adds the group if its purchase ID is new. A receipt ID may move only if all groups claiming it agree with the final ownership. The old group must be selected for replacement and drop the ID. Otherwise keep existing or use separately previewed replace.

Replace removes every local group and installs all archive groups. Preview reports the total removed and identifies existing IDs absent from the archive. Summary counts new IDs as added, differing matched IDs as replaced, and matching identical groups as skipped (no logical change). Cross-owner collisions are disclosed in preview and resolved by the explicit confirmation of full replacement. Every incoming group belongs to exactly one summary count.

Apply requires the preview mutation token. All changes and baseline updates commit together. Only successful browser download handoff updates the export date. Cancellation aborts any in-flight write transaction and discards prepared archives before commit.
