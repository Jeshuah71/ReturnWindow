import type { Purchase } from '../domain/purchases';
import type { BackupLibrary, Receipt } from '../storage/purchases';

export type Choice = 'local' | 'imported';
export type Mode = 'merge' | 'replace';

function canonical(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
    .map(([key, field]) => [key, canonical(field)]));
}

function group(library: BackupLibrary) {
  const receipts = new Map<string, Receipt[]>();
  for (const receipt of library.receipts) {
    const owned = receipts.get(receipt.purchaseId) ?? [];
    owned.push(receipt);
    receipts.set(receipt.purchaseId, owned);
  }
  return new Map(library.purchases.map(purchase => [
    purchase.id, { purchase, receipts: receipts.get(purchase.id) ?? [] },
  ]));
}

function equivalent(
  a: { purchase: Purchase; receipts: Receipt[] },
  b: { purchase: Purchase; receipts: Receipt[] },
) {
  const fields = (receipts: Receipt[]) => receipts.map(({ blob: _blob, ...metadata }) => metadata)
    .sort((left, right) => left.id.localeCompare(right.id));
  return JSON.stringify(canonical(a.purchase)) === JSON.stringify(canonical(b.purchase))
    && JSON.stringify(fields(a.receipts).map(canonical)) === JSON.stringify(fields(b.receipts).map(canonical));
}

export function previewRestore(local: BackupLibrary, incoming: BackupLibrary) {
  const existing = group(local);
  const imported = group(incoming);
  const owners = new Map(local.receipts.map(receipt => [receipt.id, receipt.purchaseId]));
  const groups = [...imported.values()].map(entry => {
    const previous = existing.get(entry.purchase.id);
    const collisions = entry.receipts.flatMap(receipt => {
      const owner = owners.get(receipt.id);
      return owner && owner !== entry.purchase.id ? [{ receipt, owner }] : [];
    });
    const identical = !!previous && equivalent(previous, entry);
    return { ...entry, previous, collisions, identical, conflict: collisions.length > 0 || (!!previous && !identical) };
  });
  return { groups, existing, absent: local.purchases.length - groups.filter(entry => entry.previous).length };
}

export function resolveRestore(preview: ReturnType<typeof previewRestore>, mode: Mode, choices: Map<string, Choice>) {
  const counts = { added: 0, skipped: 0, replaced: 0, kept: 0 };
  const selected = new Map<string, typeof preview.groups[number]>();
  for (const entry of preview.groups) {
    if (mode === 'replace') selected.set(entry.purchase.id, entry);
    if (entry.identical) {
      counts.skipped++;
      continue;
    }
    if (mode === 'merge' && entry.conflict) {
      const choice = choices.get(entry.purchase.id);
      if (!choice) return { error: 'Choose a resolution for every conflict.' } as const;
      if (choice === 'local') {
        counts.kept++;
        continue;
      }
    }
    selected.set(entry.purchase.id, entry);
    if (entry.previous) counts.replaced++;
    else counts.added++;
  }
  if (mode === 'merge') {
    for (const entry of selected.values()) {
      for (const { owner, receipt } of entry.collisions) {
        const replacement = selected.get(owner);
        if (!replacement || replacement.receipts.some(value => value.id === receipt.id)) {
          return { error: 'A selected receipt is still owned by an existing purchase. Keep that conflict local or preview Replace.' } as const;
        }
      }
    }
  }
  return {
    counts,
    writes: {
      replace: mode === 'replace',
      purchases: [...selected.values()].map(entry => entry.purchase),
      receipts: [...selected.values()].flatMap(entry => entry.receipts),
    },
  } as const;
}
