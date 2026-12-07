import { expect, test, type Page } from '@playwright/test';

declare const Buffer: { from(value: string, encoding: 'base64'): Uint8Array };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Ready to use offline.')).toBeVisible();
}

async function add(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  await page.getByLabel('Item name').fill(name);
  await page.getByLabel('Return period (days)').fill('30');
  await page.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function attach(page: Page, name: string) {
  await page.getByRole('button', { name: `Receipts for ${name}` }).click();
  await page.locator('input[type=file][multiple]').setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('1 receipt added.')).toBeVisible();
  await page.getByRole('button', { name: 'Preview proof.png' }).click();
  await expect.poll(() => page.getByRole('img', { name: 'Receipt proof.png' }).evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(1);
  await page.getByRole('button', { name: 'Done', exact: true }).click();
}

test('precaches only application files and runs purchase, receipt, calendar and backup journeys offline', async ({ page, context, browserName, request }) => {
  expect(browserName).toBe('chromium');
  const violations: string[] = [];
  const outgoing: string[] = [];
  context.on('request', outgoingRequest => outgoing.push(outgoingRequest.url()));
  await page.addInitScript(() => {
    const storageRequests = { count: 0 };
    Object.assign(window, { storageRequests });
    Object.defineProperty(navigator.storage, 'persist', {
      value: async () => { storageRequests.count += 1; return false; },
    });
    document.addEventListener('securitypolicyviolation', event => console.log('CSP', event.violatedDirective, event.blockedURI, event.sourceFile));
  });
  page.on('console', message => {
    if (message.text().startsWith('CSP ')) violations.push(message.text());
  });
  const response = await request.get('/');
  expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  const manifest = await (await request.get('/manifest.webmanifest')).json();
  expect(manifest).toMatchObject({ name: 'ReturnWindow', display: 'standalone', start_url: './' });
  for (const size of [192, 512]) {
    const icon = await request.get(`/icon-${size}.png`);
    expect(icon.headers()['content-type']).toContain('image/png');
    const bytes = await icon.body();
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  }
  await open(page);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/icon-192.png');
  const cdp = await context.newCDPSession(page);
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
  await cdp.detach();
  expect(await page.evaluate(() => (window as unknown as { storageRequests: { count: number } }).storageRequests.count)).toBe(0);
  await expect(page.getByText(/ReturnWindow uploads nothing/)).toBeVisible();
  await page.getByRole('button', { name: 'Request storage protection' }).click();
  await expect(page.getByText(/did not grant storage protection/)).toBeVisible();
  await page.getByRole('button', { name: 'Close storage disclosure' }).click();

  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await expect(page.getByText(/ReturnWindow uploads nothing/)).toBeHidden();
  await page.getByRole('button', { name: 'Storage and privacy' }).click();
  await expect(page.getByText(/ReturnWindow uploads nothing/)).toBeVisible();
  await add(page, 'Offline camera');
  await attach(page, 'Offline camera');
  await page.getByRole('button', { name: 'Export all reminders' }).click();
  const calendar = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .ics' }).click();
  expect((await calendar).suggestedFilename()).toBe('returnwindow-reminders.ics');

  await page.getByRole('button', { name: 'Export backup' }).click();
  const zip = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup ZIP' }).click();
  const file = await (await zip).path();
  await expect(page.getByText('Backup download started.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Offline camera' }).click();
  await page.getByRole('button', { name: 'Delete purchase', exact: true }).click();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  await page.getByLabel('Backup ZIP file').setInputFiles(file);
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  await expect(page.getByText(/Restore complete. 1 added/)).toBeVisible();

  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    return (await Promise.all(keys.map(async key => (await (await caches.open(key)).keys())
      .map(request => new URL(request.url).pathname)))).flat().sort();
  });
  expect(cached).toHaveLength(7);
  expect(cached).toEqual(expect.arrayContaining(['/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png']));
  expect(cached.filter(path => /^\/assets\/(index|archive\.worker)-/.test(path))).toHaveLength(3);
  expect(outgoing.filter(url => !url.startsWith(new URL(page.url()).origin + '/') && !url.startsWith('blob:'))).toEqual([]);
  expect(outgoing.join('\n')).not.toMatch(/Offline.camera|proof\.png/);
  expect(violations).toEqual([]);
});

test('defers for an unresponsive or busy tab, then updates both pages and preserves IndexedDB', async ({ page, context, request }) => {
  await open(page);
  await add(page, 'Preserved camera');
  await attach(page, 'Preserved camera');

  const old = await context.newPage();
  await old.addInitScript(() => navigator.serviceWorker.addEventListener('message', event => {
    if (event.data?.type === 'returnwindow:reserve') event.stopImmediatePropagation();
  }));
  await open(old);
  const other = await context.newPage();
  await other.addInitScript(() => {
    const original = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, options) {
      const send = () => original.call(this, message, Array.isArray(options) ? { transfer: options } : options);
      if (message.kind !== 'export') {
        send();
        return;
      }
      Object.assign(window, { finishBackup: send });
    };
  });
  await open(other);

  expect((await request.post('/__test_release')).status()).toBe(204);
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update().then(() => {}));
  const apply = page.getByRole('button', { name: 'Apply update' });
  const deferred = page.getByText(/Update deferred/);
  await apply.click();
  await expect(deferred).toBeVisible();
  await expect(page).toHaveTitle('ReturnWindow');
  await old.close();

  await other.getByRole('button', { name: 'Edit Preserved camera' }).click();
  await other.getByLabel('Item name').fill('Unsaved draft');
  await apply.click();
  await expect(deferred).toBeVisible();
  await expect(other.getByLabel('Item name')).toHaveValue('Unsaved draft');
  await other.keyboard.press('Escape');

  await other.getByRole('button', { name: 'Export backup' }).click();
  await other.getByRole('button', { name: 'Download backup ZIP' }).click();
  await expect.poll(() => other.evaluate(() => 'finishBackup' in window)).toBe(true);
  await apply.click();
  await expect(deferred).toBeVisible();
  const download = other.waitForEvent('download');
  await other.evaluate(() => (window as unknown as { finishBackup: () => void }).finishBackup());
  await download;
  await expect(other.getByText('Backup download started.')).toBeVisible();

  // Simulate the transaction lease still being held after the dialog has closed.
  await other.evaluate(async () => {
    await new Promise<void>(acquired => {
      void navigator.locks.request('returnwindow-update', { mode: 'shared' }, () => new Promise<void>(release => {
        Object.assign(window, { releaseWrite: release });
        acquired();
      }));
    });
  });
  await apply.click();
  await expect(deferred).toBeVisible();
  await other.evaluate(() => (window as unknown as { releaseWrite: () => void }).releaseWrite());

  await apply.click();
  await expect(page).toHaveTitle('ReturnWindow updated');
  await expect(other).toHaveTitle('ReturnWindow updated');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Preserved camera' })).toBeVisible();
  await page.getByRole('button', { name: 'Receipts for Preserved camera' }).click();
  const receipt = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download proof.png' }).click();
  const bytes: number[] = [];
  for await (const chunk of await (await receipt).createReadStream()) bytes.push(...chunk);
  expect(bytes).toEqual(Array.from(png));
});
