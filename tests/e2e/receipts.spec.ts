import { expect, test, type Locator, type Page } from '@playwright/test';

// The project has no Node typings; this declares the Node Buffer subset these tests use.
declare const Buffer: {
  from(data: string | number[], encoding?: 'base64'): Uint8Array;
  alloc(size: number, fill?: number): Uint8Array;
  concat(list: Uint8Array[]): Uint8Array;
};

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const pdf = Buffer.from(minimalPdf());
const opaquePdf = Buffer.from('%PDF-1.7\nnot a parsable body\n%%EOF\n');
const headerOnlyPdf = Buffer.from('%PDF-');
const corruptPng = Buffer.concat([png.subarray(0, 8), Buffer.from('not really an image')]);
const file = (name: string, buffer: Uint8Array, mimeType = 'application/octet-stream') => ({ name, mimeType, buffer });

/** A minimal one-page PDF with a correct cross-reference table. */
function minimalPdf() {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>'];
  let text = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = text.length;
    text += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = text.length;
  text += `xref\n0 4\n0000000000 65535 f\r\n${offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n\r\n`).join('')}`;
  return `${text}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}

async function addPurchase(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name').fill(name);
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByText('Purchase added.')).toBeVisible();
}

async function choose(page: Page, dialog: Locator, files: ReturnType<typeof file>[], button = 'Choose files') {
  const chooser = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: button }).click();
  await (await chooser).setFiles(files);
}

async function downloadBytes(page: Page, dialog: Locator, name: string) {
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: `Download ${name}` }).click();
  const download = await pending;
  const chunks: Uint8Array[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  return { filename: download.suggestedFilename(), bytes: Buffer.concat(chunks) };
}

test('attaches, refuses, previews, downloads and removes receipts across reloads', async ({ page }) => {
  await page.goto('/');
  await addPurchase(page, 'Headphones');
  const library = page.getByRole('region', { name: 'Purchases', exact: true });
  await library.getByRole('button', { name: 'Receipts for Headphones' }).click();
  const dialog = page.getByRole('dialog', { name: 'Receipts for Headphones' });
  await expect(dialog.getByText('No receipts yet.')).toBeVisible();

  const camera = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Take photo' }).click();
  expect(await (await camera).element().getAttribute('capture')).toBe('environment');

  const oversize = Buffer.alloc(10_485_761);
  oversize.set(png);
  await choose(page, dialog, [
    file('receipt.png', png, 'image/png'),
    file('Order: 42.pdf', pdf, 'application/pdf'),
    file('fake.jpg', Buffer.from('plain text'), 'image/jpeg'),
    file('photo.heic', Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic')]), 'image/heic'),
    file('huge.png', oversize, 'image/png'),
  ]);
  await expect(dialog.getByRole('status').getByText('2 receipts added.')).toBeVisible();
  const alert = dialog.getByRole('alert');
  await expect(alert.getByText(/fake\.jpg isn’t a supported receipt.*JPEG, PNG, WebP or PDF/)).toBeVisible();
  await expect(alert.getByText(/photo\.heic isn’t a supported receipt.*HEIC/)).toBeVisible();
  await expect(alert.getByText('huge.png is larger than the 10 MB receipt limit. Choose a smaller file.')).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Attached receipts' }).getByRole('listitem')).toHaveCount(2);

  await page.reload();
  await library.getByRole('button', { name: 'Receipts for Headphones' }).click();
  await expect(dialog.getByText(`PDF · ${pdf.length} B`)).toBeVisible();
  expect(await downloadBytes(page, dialog, 'receipt.png')).toEqual({ filename: 'receipt.png', bytes: png });
  expect(await downloadBytes(page, dialog, 'Order: 42.pdf')).toEqual({ filename: 'Order_ 42.pdf', bytes: pdf });
  await expect(dialog.getByRole('button', { name: 'Preview Order: 42.pdf' })).toHaveCount(0);
  await expect(dialog.locator('iframe, embed, object')).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Preview receipt.png' }).click();
  const image = dialog.getByRole('img', { name: 'Receipt receipt.png' });
  await expect(image).toBeVisible();
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
  expect(await image.getAttribute('src')).toMatch(/^blob:/);

  await choose(page, dialog, [
    file('broken.png', corruptPng), file('a.png', png), file('b.png', png), file('c.png', png),
  ]);
  await expect(dialog.getByRole('status').getByText('3 receipts added.')).toBeVisible();
  await expect(dialog.getByRole('alert').getByText(/c\.png.*5 receipts, the maximum/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Choose files' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Preview broken.png' }).click();
  await expect(dialog.getByText('This image can’t be displayed.', { exact: false })).toBeVisible();

  await dialog.getByRole('button', { name: 'Remove a.png' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog.getByRole('button', { name: 'Remove a.png' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Remove a.png' }).click();
  await dialog.getByRole('button', { name: 'Remove receipt', exact: true }).click();
  await expect(dialog.getByRole('status').getByText('Receipt removed.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Choose files' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(library.getByRole('button', { name: 'Receipts for Headphones' })).toBeFocused();

  await page.reload();
  await expect(library.getByRole('heading', { name: 'Headphones' })).toBeVisible();
  await library.getByRole('button', { name: 'Receipts for Headphones' }).click();
  await expect(dialog.getByRole('list', { name: 'Attached receipts' }).getByRole('listitem')).toHaveCount(4);
  await expect(dialog.getByText('a.png')).toHaveCount(0);
});

test('storage enforces limits, rolls back failures and cascades purchase deletion', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async path => {
    const storage: typeof import('../../src/storage/purchases') = await import(path);
    const database = new storage.PurchaseDatabase('returnwindow-receipt-test');
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0, 255, 7]);
    const receipt = { name: 'r.pdf', type: 'application/pdf', size: 8, sha256: 'x', blob: new Blob([bytes]) } as const;
    const fields = { name: 'Owner', status: 'open', purchaseDate: '2026-01-01', returnStart: 'purchase' } as const;
    try {
      const owner = await database.add(fields, '2026-01-01');
      const other = await database.add({ ...fields, name: 'Other' }, '2026-01-01');
      await database.attachReceipt(other, receipt);
      for (let index = 0; index < 5; index += 1) await database.attachReceipt(owner, receipt);
      let limited = false;
      try {
        await database.attachReceipt(owner, receipt);
      } catch (error) {
        limited = error instanceof storage.ReceiptLimitReached;
      }
      let missingOwner = false;
      try {
        await database.attachReceipt('missing', receipt);
      } catch (error) {
        missingOwner = error instanceof storage.PurchaseConflict;
      }

      const [first] = await database.listReceipts(owner);
      await database.removeReceipt(first.id);
      const before = await database.snapshot();
      const fail = () => { throw new Error('Injected write failure'); };
      database.table('settings').hook('updating', fail);
      let failedAttach = false;
      try {
        await database.attachReceipt(owner, receipt);
      } catch {
        failedAttach = true;
      } finally {
        database.table('settings').hook('updating').unsubscribe(fail);
      }
      const afterFailure = await database.snapshot();
      database.close();

      const reopened = new storage.PurchaseDatabase('returnwindow-receipt-test');
      const stored = await reopened.listReceipts(owner);
      const roundTrip = Array.from(new Uint8Array(await stored[0].blob.arrayBuffer()));
      let missingReceipt = false;
      try {
        await reopened.removeReceipt(first.id);
      } catch (error) {
        missingReceipt = error instanceof storage.PurchaseConflict;
      }
      await reopened.remove(owner, (await reopened.snapshot()).mutationToken);
      const remaining = await reopened.table('receipts').toArray();
      reopened.close();
      return {
        limited, missingOwner, failedAttach, missingReceipt,
        countAfterFailure: stored.length, tokenUnchanged: before.mutationToken === afterFailure.mutationToken,
        roundTrip, remainingOwners: remaining.map(row => row.purchaseId === other),
      };
    } finally {
      await new storage.PurchaseDatabase('returnwindow-receipt-test').delete();
    }
  }, '/src/storage/purchases.ts');
  expect(result).toEqual({
    limited: true, missingOwner: true, failedAttach: true, missingReceipt: true,
    countAfterFailure: 4, tokenUnchanged: true,
    roundTrip: [0x25, 0x50, 0x44, 0x46, 0x2d, 0, 255, 7], remainingOwners: [true],
  });
});

test('reports a storage quota failure without changing existing receipts', async ({ page }) => {
  // Real bounded quota via CDP did not take effect in this Chromium build, so inject QuotaExceededError
  // into the real IndexedDB transaction after the receipt write, proving that write rolls back.
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'settings' && (window as { failQuota?: boolean }).failQuota) {
        throw new DOMException('Injected quota failure', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await addPurchase(page, 'Camera');
  await page.getByRole('button', { name: 'Receipts for Camera' }).click();
  const dialog = page.getByRole('dialog', { name: 'Receipts for Camera' });
  await choose(page, dialog, [file('kept.png', png)]);
  await expect(dialog.getByRole('status').getByText('1 receipt added.')).toBeVisible();

  await page.evaluate(() => { (window as { failQuota?: boolean }).failQuota = true; });
  await choose(page, dialog, [file('large.png', png)]);
  await expect(dialog.getByRole('alert').getByText(/large\.png wasn’t added because browser storage is full/)).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'Attached receipts' }).getByRole('listitem')).toHaveCount(1);
  await page.evaluate(() => { (window as { failQuota?: boolean }).failQuota = false; });

  await page.reload();
  await page.getByRole('button', { name: 'Receipts for Camera' }).click();
  await expect(dialog.getByRole('list', { name: 'Attached receipts' }).getByRole('listitem')).toHaveCount(1);
  expect(await downloadBytes(page, dialog, 'kept.png')).toEqual({ filename: 'kept.png', bytes: png });
});

test('accepts real and opaque PDFs, refuses incomplete PDF signatures, discloses limits and recovers from a hashing failure', async ({ page }) => {
  const generator = await page.context().newPage();
  await generator.setContent('<h1>Receipt</h1><p>Total 12.00</p>');
  const realPdf = await generator.pdf();
  await generator.close();

  await page.addInitScript(() => {
    const digest = SubtleCrypto.prototype.digest;
    SubtleCrypto.prototype.digest = function (...args: Parameters<typeof digest>) {
      if ((window as { failDigest?: boolean }).failDigest) return Promise.reject(new DOMException('Injected', 'OperationError'));
      return digest.apply(this, args);
    };
  });
  await page.goto('/');
  await addPurchase(page, 'Printer');
  await page.getByRole('button', { name: 'Receipts for Printer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Receipts for Printer' });
  const items = dialog.getByRole('list', { name: 'Attached receipts' }).getByRole('listitem');

  await choose(page, dialog, [
    file('kept.png', png),
    file('real.pdf', realPdf, 'application/pdf'),
    file('truncated.pdf', realPdf.subarray(0, realPdf.length - 20), 'application/pdf'),
    file('header-only.pdf', headerOnlyPdf, 'application/pdf'),
    file('opaque.pdf', opaquePdf, 'application/pdf'),
  ]);
  await expect(dialog.getByText(/PDFs are kept unchanged and can only be downloaded.*not checked/)).toBeVisible();
  await expect(dialog.getByRole('status').getByText('3 receipts added.')).toBeVisible();
  const alert = dialog.getByRole('alert');
  await expect(alert.getByText(/truncated\.pdf can’t be read because the PDF is incomplete or damaged/)).toBeVisible();
  await expect(alert.getByText(/header-only\.pdf can’t be read because the PDF is incomplete or damaged/)).toBeVisible();
  await expect(items).toHaveCount(3);
  await expect(dialog.getByRole('button', { name: 'Preview opaque.pdf' })).toHaveCount(0);

  await page.evaluate(() => { (window as { failDigest?: boolean }).failDigest = true; });
  await choose(page, dialog, [file('retry.png', png)]);
  await expect(dialog.getByRole('alert').getByText(/retry\.png couldn’t be checked before saving.*Try again/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Choose files' })).toBeEnabled();
  await expect(dialog.getByRole('button', { name: 'Choose files' })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeEnabled();
  await expect(items).toHaveCount(3);

  await page.evaluate(() => { (window as { failDigest?: boolean }).failDigest = false; });
  await choose(page, dialog, [file('retry.png', png)]);
  await expect(dialog.getByRole('status').getByText('1 receipt added.')).toBeVisible();
  await expect(items).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();

  await page.reload();
  await page.getByRole('button', { name: 'Receipts for Printer' }).click();
  await expect(items).toHaveCount(4);
  expect(await downloadBytes(page, dialog, 'opaque.pdf')).toEqual({ filename: 'opaque.pdf', bytes: opaquePdf });
  expect(await downloadBytes(page, dialog, 'kept.png')).toEqual({ filename: 'kept.png', bytes: png });
  expect(await downloadBytes(page, dialog, 'real.pdf')).toEqual({ filename: 'real.pdf', bytes: Buffer.from([...realPdf]) });
});

test('receipt dialog fits a small viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  await addPurchase(page, 'A purchase with a rather long descriptive name');
  await page.getByRole('button', { name: /^Receipts for/ }).click();
  const dialog = page.getByRole('dialog');
  await choose(page, dialog, [file('a-very-long-receipt-filename-without-any-breaks-at-all.pdf', pdf)]);
  await expect(dialog.getByRole('status').getByText('1 receipt added.')).toBeVisible();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
