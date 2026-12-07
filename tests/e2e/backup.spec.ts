import { expect, test, type Page } from '@playwright/test';
import { BlobReader, BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';

declare const Buffer: { from(value: ArrayBuffer | string): Uint8Array };

const firstId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';
const receiptId = '00000000-0000-4000-8000-000000000003';
const record = { id: firstId, name: 'Archive purchase', purchaseDate: '2099-01-01', status: 'open', returnStart: 'purchase' };
const pdf = '%PDF-1.7\nTest receipt\n%%EOF\n';

async function archive(purchases: object[], receipts: object[] = [], files: Record<string, Blob> = {}) {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  await writer.add('manifest.json', new TextReader(JSON.stringify({ format: 'returnwindow', version: 1, purchases, receipts })));
  for (const [name, blob] of Object.entries(files)) await writer.add(name, new BlobReader(blob));
  return Buffer.from(await (await writer.close()).arrayBuffer());
}

async function selectArchive(page: Page, buffer: Uint8Array) {
  await page.getByLabel('Backup ZIP file').setInputFiles({ name: 'fixture.zip', mimeType: 'application/zip', buffer });
}

async function openRestore(page: Page) {
  await page.getByRole('button', { name: 'Restore backup' }).click();
  return page.getByRole('dialog');
}

async function add(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  await page.getByLabel('Item name').fill(name);
  await page.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Restore backup' })).toBeVisible();
});

test('exports with disclosure, restores receipt bytes and repeated merge skips identical groups', async ({ page }) => {
  await add(page, 'Round trip');
  await page.getByRole('button', { name: 'Receipts for Round trip' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose files' }).click();
  await (await chooser).setFiles({ name: 'proof.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
  await expect(page.getByText('proof.pdf')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Export backup' }).click();
  await expect(page.getByText(/It is unencrypted/)).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup ZIP' }).click();
  const path = await (await pending).path();
  await expect(page.getByText('Backup download started.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Round trip' }).click();
  await page.getByRole('button', { name: 'Delete purchase', exact: true }).click();

  await openRestore(page);
  await page.getByLabel('Backup ZIP file').setInputFiles(path);
  await expect(page.getByText('1 to add, 0 identical, 0 conflicting.')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  await expect(page.getByText(/1 added, 0 identical skipped/)).toBeVisible();
  await openRestore(page);
  await page.getByLabel('Backup ZIP file').setInputFiles(path);
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  await expect(page.getByText(/0 added, 1 identical skipped/)).toBeVisible();
  await page.getByRole('button', { name: 'Receipts for Round trip' }).click();
  const restored = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download proof.pdf' }).click();
  const stream = await (await restored).createReadStream();
  const bytes = [];
  for await (const chunk of stream) bytes.push(String(chunk));
  expect(bytes.join('')).toBe(pdf);
});

test('rejects corrupt ZIPs, duplicate IDs and missing receipt owners without modifying data', async ({ page }) => {
  await add(page, 'Existing purchase');
  const dialog = await openRestore(page);
  const bytes = await archive([record]);
  await selectArchive(page, bytes.subarray(0, bytes.length - 15));
  await expect(dialog.getByRole('alert')).toContainText(/corrupt|truncated/);
  await selectArchive(page, await archive([record, record]));
  await expect(dialog.getByRole('alert')).toContainText('duplicate');
  await selectArchive(page, await archive([record], [{
    id: receiptId, purchaseId: secondId, name: 'receipt.pdf', size: pdf.length,
    type: 'application/pdf', sha256: 'a'.repeat(64),
  }]));
  await expect(dialog.getByRole('alert')).toContainText('missing purchase');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Existing purchase' })).toBeVisible();
});

test('reports kept conflicts and blocks cross-owner collisions until confirmed replace', async ({ page }) => {
  const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pdf))),
    byte => byte.toString(16).padStart(2, '0')).join('');
  const receipt = { id: receiptId, purchaseId: firstId, name: 'receipt.pdf', size: pdf.length, type: 'application/pdf', sha256 };
  const files = { [`receipts/${receiptId}`]: new Blob([pdf]) };
  await openRestore(page);
  await selectArchive(page, await archive([record], [receipt], files));
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  await expect(page.getByText(/1 added/)).toBeVisible();
  await expect(page.getByText('Jan 1, 2099')).toBeVisible();

  const conflicting = await archive([{ ...record, id: secondId, name: 'New owner' }],
    [{ ...receipt, purchaseId: secondId }], files);
  await openRestore(page);
  await selectArchive(page, conflicting);
  const choice = page.getByLabel(/New owner.*backup receipts/);
  await choice.selectOption('imported');
  await expect(page.getByText(/still owned by an existing purchase/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm merge' })).toBeDisabled();
  await choice.selectOption('local');
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  await expect(page.getByText(/1 conflicts kept local/)).toBeVisible();

  await openRestore(page);
  await selectArchive(page, conflicting);
  await page.getByLabel('Restore mode').selectOption('replace');
  await expect(page.getByText(/Replace removes all 1 existing purchase groups/)).toBeVisible();
  await page.getByRole('button', { name: 'Confirm replace' }).click();
  await expect(page.getByRole('heading', { name: 'New owner' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Archive purchase' })).toHaveCount(0);
});

test('cancels a running archive worker and discards a prepared preview', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const path = '/src/backup/archive.ts';
    const { runArchive } = await import(path) as typeof import('../../src/backup/archive');
    const controller = new AbortController();
    const work = runArchive({ kind: 'export', library: { purchases: [], receipts: [] } }, controller.signal, () => {});
    controller.abort();
    try {
      await work;
      return 'completed';
    } catch (error) {
      return (error as Error).name;
    }
  });
  expect(result).toBe('AbortError');
  const dialog = await openRestore(page);
  await selectArchive(page, await archive([record]));
  await expect(dialog.getByRole('button', { name: 'Confirm merge' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: record.name })).toHaveCount(0);
});

test('rolls back failed restore writes and keeps the reminder baseline', async ({ page }) => {
  const result = await page.evaluate(async purchase => {
    const path = '/src/storage/purchases.ts';
    const { PurchaseDatabase } = await import(path) as typeof import('../../src/storage/purchases');
    const database = new PurchaseDatabase();
    const id = await database.add({ name: 'Original', purchaseDate: '2026-01-01', status: 'open', returnStart: 'purchase' }, '2026-02-01');
    const receipt = {
      id: crypto.randomUUID(), purchaseId: id, type: 'application/pdf' as const,
      name: 'test.pdf', size: 1, sha256: '', blob: new Blob(['x']),
    };
    const originalReceipt = await database.attachReceipt(id, receipt);
    const before = await database.snapshot();
    let failure = '';
    try {
      await database.restoreBackup({ replace: true, purchases: [purchase], receipts: [
        { ...receipt, purchaseId: purchase.id }, { ...receipt, purchaseId: purchase.id },
      ] }, before.mutationToken, '2026-03-01', new AbortController().signal);
    } catch (error) {
      failure = (error as Error).name;
    }
    const after = await database.snapshot();
    const receipts = await database.listReceipts(id);
    await database.remove(id, after.mutationToken);
    const empty = await database.snapshot();
    database.close();
    return { failure, before, after, originalReceipt, stored: receipts[0]?.id, emptyBaseline: empty.firstPurchaseDate };
  }, { ...record, status: 'open' as const, returnStart: 'purchase' as const });
  expect(result.failure).toBe('BulkError');
  expect(result.after).toEqual(result.before);
  expect(result.stored).toBe(result.originalReceipt);
  expect(result.emptyBaseline).toBeUndefined();
});

test('shows a backup reminder at 30 calendar days and clears it only after successful export', async ({ page }) => {
  const now = new Date(2026, 5, 1, 12);
  await page.clock.setFixedTime(now);
  await page.reload();
  await add(page, 'Reminder purchase');
  await page.clock.setFixedTime(new Date(2026, 5, 30, 12));
  await page.reload();
  const reminder = page.getByText(/time to back up/);
  await expect(reminder).toHaveCount(0);
  await page.clock.setFixedTime(new Date(2026, 6, 1, 12));
  await page.reload();
  await expect(reminder).toBeVisible();
  const reminderAction = page.getByRole('button', { name: 'Back up now' });
  await reminderAction.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(reminderAction).toBeFocused();
  await expect(reminder).toBeVisible();
  await reminderAction.click();
  await page.getByRole('button', { name: 'Download backup ZIP' }).click();
  await expect(page.getByText('Backup download started.')).toBeVisible();
  await expect(reminder).toHaveCount(0);
});

test('rejects excessive compressed, expanded and entry-count fixtures in Chromium', async ({ page }) => {
  test.setTimeout(60_000);
  const result = await page.evaluate(async () => {
    const archivePath = '/src/backup/archive.ts';
    const { runArchive } = await import(archivePath) as typeof import('../../src/backup/archive');
    const zipPath = '/node_modules/@zip.js/zip.js/index.js';
    const { BlobReader, BlobWriter, ZipWriter } = await import(zipPath) as typeof import('@zip.js/zip.js');
    const signal = new AbortController().signal;
    async function message(file: Blob) {
      try {
        await runArchive({ kind: 'import', file }, signal, () => {});
        return 'accepted';
      } catch (error) {
        return (error as Error).message;
      }
    }
    const megabyte = new Blob([new Uint8Array(1024 * 1024)]);
    const ten = new Blob(Array<Blob>(10).fill(megabyte));
    const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    for (let index = 0; index < 51; index++) {
      await writer.add(`receipts/${String(index).padStart(36, '0')}`, new BlobReader(ten));
    }
    const countWriter = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    for (let index = 0; index <= 10_000; index++) {
      await countWriter.add(`receipts/${String(index).padStart(36, '0')}`);
    }
    return Promise.all([
      message(new Blob([...Array<Blob>(251).fill(megabyte)])),
      message(await writer.close()),
      message(await countWriter.close()),
    ]);
  });
  expect(result).toEqual([
    expect.stringContaining('250 MiB compressed'),
    expect.stringContaining('500 MiB expanded'),
    expect.stringContaining('10,000-entry'),
  ]);
});

test('reports a quota failure after replace writes and preserves the saved library', async ({ page }) => {
  await add(page, 'Local purchase');
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === 'settings') throw new DOMException('Injected quota failure', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  const dialog = await openRestore(page);
  await selectArchive(page, await archive([record]));
  await page.getByLabel('Restore mode').selectOption('replace');
  await dialog.getByRole('button', { name: 'Confirm replace' }).click();
  await expect(dialog.getByRole('alert')).toContainText('insufficient browser storage');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Local purchase' })).toBeVisible();
  await expect(page.getByRole('heading', { name: record.name })).toHaveCount(0);
});

test('real bounded Chromium quota rolls back merge and replace transactions', async ({ page }) => {
  const session = await page.context().newCDPSession(page);
  await session.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 1024 * 1024 });
  const result = await page.evaluate(async purchase => {
    const path = '/src/storage/purchases.ts';
    const { PurchaseDatabase } = await import(path) as typeof import('../../src/storage/purchases');
    const database = new PurchaseDatabase();
    await database.add({ ...purchase, name: 'Local purchase' }, '2026-01-01');
    const before = await database.snapshot();
    const bytes = new Uint8Array(10 * 1024 * 1024);
    bytes.set(new TextEncoder().encode('%PDF-1.7\n'));
    bytes.set(new TextEncoder().encode('%%EOF\n'), bytes.length - 6);
    const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const receipts = [{ id: crypto.randomUUID(), purchaseId: purchase.id, name: 'large.pdf',
      type: 'application/pdf' as const, size: blob.size, sha256, blob }];
    const failures: string[] = [];
    const observations = [];
    for (const replace of [false, true]) {
      try {
        await database.restoreBackup({ replace, purchases: [purchase], receipts }, before.mutationToken,
          '2026-01-02', new AbortController().signal);
        failures.push('committed');
      } catch (error) {
        failures.push(String(error));
      }
      observations.push({ snapshot: await database.snapshot(), receipts: (await database.backupSnapshot()).receipts.length });
    }
    database.close();
    return { before, failures, observations };
  }, { ...record, status: 'open' as const, returnStart: 'purchase' as const });
  expect(result.failures).toEqual([expect.stringContaining('QuotaExceededError'), expect.stringContaining('QuotaExceededError')]);
  expect(result.observations).toEqual(Array(2).fill({ snapshot: result.before, receipts: 0 }));
});

test('rejects a restore when another tab changes the library after preview', async ({ page, context }) => {
  const dialog = await openRestore(page);
  await selectArchive(page, await archive([record]));
  const confirm = dialog.getByRole('button', { name: 'Confirm merge' });
  await expect(confirm).toBeEnabled();

  const other = await context.newPage();
  await other.goto('/');
  await add(other, 'Added after preview');
  await confirm.click();

  await expect(dialog.getByRole('alert')).toContainText('Your library changed since the preview.');
  await expect(confirm).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Added after preview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: record.name })).toHaveCount(0);
});

test('backup export errors distinguish corrupt receipts from archive limits', async ({ page }) => {
  const message = await page.evaluate(async () => {
    const path = '/src/backup/archive.ts';
    const { runArchive } = await import(path) as typeof import('../../src/backup/archive');
    const receipt = {
      id: '00000000-0000-4000-8000-000000000003',
      purchaseId: '00000000-0000-4000-8000-000000000001',
      name: 'receipt.pdf', type: 'application/pdf' as const, size: 20,
      sha256: '0'.repeat(64), blob: new Blob(['corrupt']),
    };
    try {
      await runArchive({
        kind: 'export',
        library: { purchases: [{ id: receipt.purchaseId, name: 'Fixture', purchaseDate: '2026-01-01', status: 'open', returnStart: 'purchase' }], receipts: [receipt] },
      }, new AbortController().signal, () => {});
      return '';
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(message).toBe('A receipt has an incorrect size. Check your library and try again.');
});
