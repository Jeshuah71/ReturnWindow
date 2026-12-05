import Dexie, { type Table } from 'dexie';
import type { Purchase, PurchaseFields } from '../domain/purchases';
import { maxReceiptsPerPurchase, type PreparedReceipt } from '../receipts/files';

export type Receipt = PreparedReceipt & { id: string; purchaseId: string };
type Settings = { id: 'library'; mutationToken: string; firstPurchaseDate?: string; lastBackupDate?: string };
export type PurchaseSnapshot = {
  purchases: Purchase[]; mutationToken?: string; firstPurchaseDate?: string; lastBackupDate?: string;
};
export type BackupLibrary = { purchases: Purchase[]; receipts: Receipt[] };


export class PurchaseConflict extends Error {
  constructor() {
    super('The purchase library changed. Close this dialog and try again with the latest data.');
  }
}

export class ReceiptLimitReached extends Error {
  constructor() {
    super(`This purchase already has ${maxReceiptsPerPurchase} receipts, the maximum. Remove one to add another.`);
  }
}

export class PurchaseDatabase extends Dexie {
  private purchases!: Table<Purchase, string>;
  private receipts!: Table<Receipt, string>;
  private settings!: Table<Settings, 'library'>;

  constructor(name = 'returnwindow') {
    super(name);
    this.version(1).stores({ purchases: 'id', receipts: 'id,purchaseId', settings: 'id' });
  }

  snapshot(): Promise<PurchaseSnapshot> {
    return this.transaction('r', this.purchases, this.settings, async () => {
      const purchases = await this.purchases.toArray();
      const settings = await this.settings.get('library');
      return { ...settings, purchases };
    });
  }

  backupSnapshot(): Promise<BackupLibrary & { mutationToken?: string }> {
    return this.transaction('r', this.purchases, this.receipts, this.settings, async () => ({
      purchases: await this.purchases.toArray(),
      receipts: await this.receipts.toArray(),
      mutationToken: (await this.settings.get('library'))?.mutationToken,
    }));
  }

  markBackupExport(today: string): Promise<void> {
    return this.transaction('rw', this.settings, async () => {
      const settings = await this.settings.get('library');
      await this.settings.put({ id: 'library', mutationToken: settings?.mutationToken ?? crypto.randomUUID(),
        firstPurchaseDate: settings?.firstPurchaseDate, lastBackupDate: today });
    });
  }

  restoreBackup(writes: BackupLibrary & { replace: boolean }, expectedToken: string | undefined,
    today: string, signal: AbortSignal): Promise<void> {
    return this.transaction('rw', this.purchases, this.receipts, this.settings, async transaction => {
      signal.throwIfAborted();
      const abort = () => transaction.abort();
      signal.addEventListener('abort', abort, { once: true });
      transaction.on('complete', () => signal.removeEventListener('abort', abort));
      transaction.on('abort', () => signal.removeEventListener('abort', abort));
      const settings = await this.settings.get('library');
      if (settings?.mutationToken !== expectedToken) throw new PurchaseConflict();
      const ids = new Set(writes.purchases.map(purchase => purchase.id));
      if (ids.size !== writes.purchases.length || writes.receipts.some(receipt => !ids.has(receipt.purchaseId))) {
        throw new Error('Invalid purchase or receipt ownership in the restore plan.');
      }
      if (!writes.replace && !writes.purchases.length) return;
      if (writes.replace) {
        await this.receipts.clear();
        await this.purchases.clear();
      } else {
        await this.receipts.where('purchaseId').anyOf(writes.purchases.map(purchase => purchase.id)).delete();
      }
      await this.purchases.bulkPut(writes.purchases);
      await this.receipts.bulkAdd(writes.receipts);
      const nonempty = await this.purchases.count();
      const first = writes.replace ? today : settings?.firstPurchaseDate ?? today;
      await this.recordMutation(nonempty ? first : undefined);
      signal.throwIfAborted();
    });
  }

  async add(fields: PurchaseFields, today: string): Promise<string> {
    const id = crypto.randomUUID();
    await this.transaction('rw', this.purchases, this.settings, async () => {
      const settings = await this.settings.get('library');
      await this.purchases.add({ ...fields, status: 'open', id });
      await this.recordMutation(settings?.firstPurchaseDate ?? today);
    });
    return id;
  }

  update(id: string, fields: PurchaseFields, expectedToken?: string): Promise<void> {
    return this.transaction('rw', this.purchases, this.settings, async () => {
      const settings = await this.checkCurrent(id, expectedToken);
      await this.purchases.put({ ...fields, id });
      await this.recordMutation(settings?.firstPurchaseDate);
    });
  }

  remove(id: string, expectedToken?: string): Promise<void> {
    return this.transaction('rw', this.purchases, this.receipts, this.settings, async () => {
      const settings = await this.checkCurrent(id, expectedToken);
      await this.receipts.where('purchaseId').equals(id).delete();
      await this.purchases.delete(id);
      await this.recordMutation(await this.purchases.count() ? settings?.firstPurchaseDate : undefined);
    });
  }

  /** Loads one purchase's receipts, including Blob handles, ordered by filename then ID. */
  async listReceipts(purchaseId: string): Promise<Receipt[]> {
    const receipts = await this.receipts.where('purchaseId').equals(purchaseId).toArray();
    return receipts.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  }

  /** Adds a validated receipt, enforcing purchase existence and the receipt limit in the write transaction. */
  async attachReceipt(purchaseId: string, receipt: PreparedReceipt): Promise<string> {
    const id = crypto.randomUUID();
    await this.transaction('rw', this.purchases, this.receipts, this.settings, async () => {
      const settings = await this.settings.get('library');
      if (!await this.purchases.get(purchaseId)) throw new PurchaseConflict();
      if (await this.receipts.where('purchaseId').equals(purchaseId).count() >= maxReceiptsPerPurchase) {
        throw new ReceiptLimitReached();
      }
      await this.receipts.add({ ...receipt, id, purchaseId });
      await this.recordMutation(settings?.firstPurchaseDate);
    });
    return id;
  }

  removeReceipt(id: string): Promise<void> {
    return this.transaction('rw', this.receipts, this.settings, async () => {
      const settings = await this.settings.get('library');
      if (!await this.receipts.get(id)) throw new PurchaseConflict();
      await this.receipts.delete(id);
      await this.recordMutation(settings?.firstPurchaseDate);
    });
  }

  private async checkCurrent(id: string, expectedToken?: string): Promise<Settings | undefined> {
    const settings = await this.settings.get('library');
    if (settings?.mutationToken !== expectedToken || !await this.purchases.get(id)) {
      throw new PurchaseConflict();
    }
    return settings;
  }

  private async recordMutation(firstPurchaseDate?: string): Promise<void> {
    const settings = await this.settings.get('library');
    await this.settings.put({ ...settings, id: 'library', firstPurchaseDate, mutationToken: crypto.randomUUID() });
  }
}
