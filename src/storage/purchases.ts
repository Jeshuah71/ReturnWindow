import Dexie, { type Table } from 'dexie';
import type { Purchase, PurchaseFields } from '../domain/purchases';

type ReceiptReference = { id: string; purchaseId: string };
type Settings = { id: 'library'; mutationToken: string; firstPurchaseDate?: string };
export type PurchaseSnapshot = { purchases: Purchase[]; mutationToken?: string };

export class PurchaseConflict extends Error {
  constructor() {
    super('The purchase library changed. Close this dialog and try again with the latest data.');
  }
}

export class PurchaseDatabase extends Dexie {
  private purchases!: Table<Purchase, string>;
  private receipts!: Table<ReceiptReference, string>;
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
