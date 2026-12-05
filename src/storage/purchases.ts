import Dexie, { type Table } from 'dexie';
import type { Purchase, PurchaseFields } from '../domain/purchases';
import { maxReceiptsPerPurchase, type PreparedReceipt } from '../receipts/files';

export type Receipt = PreparedReceipt & { id: string; purchaseId: string };
type Settings = { id: 'library'; mutationToken: string; firstPurchaseDate?: string };
export type PurchaseSnapshot = { purchases: Purchase[]; mutationToken?: string };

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
      return { purchases, mutationToken: settings?.mutationToken };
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
    await this.settings.put({ id: 'library', firstPurchaseDate, mutationToken: crypto.randomUUID() });
  }
}
