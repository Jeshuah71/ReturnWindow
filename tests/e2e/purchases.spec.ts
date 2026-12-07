import { expect, test } from '@playwright/test';

test('validates, adds, edits and deletes purchases across reloads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'No purchases yet' })).toBeVisible();
  await page.getByRole('button', { name: 'Add your first purchase' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(dialog.getByText('Enter an item name.')).toBeVisible();
  await expect(dialog.getByLabel('Item name')).toBeFocused();
  await dialog.getByLabel('Item name').fill('Café grinder');
  await dialog.getByLabel('Retailer').fill('Market');
  await dialog.getByLabel('Return period (days)').fill('0');
  await dialog.getByLabel('Duration (months)').fill('12');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByText('Purchase added.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Upcoming returns' }).getByRole('button', { name: 'Café grinder' })).toBeVisible();
  await page.reload();
  const library = page.getByRole('region', { name: 'Purchases', exact: true });
  await expect(library.getByRole('heading', { name: 'Café grinder' })).toBeVisible();
  await expect(library.getByRole('listitem').getByText('Last day')).toBeVisible();
  await expect(library.getByRole('listitem').getByText('Active')).toBeVisible();

  await library.getByRole('button', { name: 'Edit Café grinder' }).click();
  await dialog.getByLabel('Purchase status').selectOption('returned');
  await dialog.getByLabel('Notes').fill('Gift for Alex');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByText('Purchase updated.')).toBeVisible();
  await page.reload();
  await expect(library.getByText('Gift for Alex')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Upcoming returns' }).getByText('No upcoming returns.')).toBeVisible();

  await library.getByLabel('Search purchases').fill('CAFE');
  await library.getByLabel('Purchase status').selectOption('kept');
  await expect(library.getByRole('heading', { name: 'No matching purchases' })).toBeVisible();
  await library.getByLabel('Purchase status').selectOption('returned');
  await expect(library.getByRole('heading', { name: 'Café grinder' })).toBeVisible();
  await library.getByRole('button', { name: 'Clear filters' }).click();
  await expect(library.getByLabel('Search purchases')).toHaveValue('');

  await library.getByRole('button', { name: 'Delete Café grinder' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(library.getByRole('heading', { name: 'Café grinder' })).toBeVisible();
  await library.getByRole('button', { name: 'Delete Café grinder' }).click();
  await dialog.getByRole('button', { name: 'Delete purchase', exact: true }).click();
  await expect(page.getByText('Purchase deleted.')).toBeVisible();
  await page.reload();
  await expect(library.getByRole('heading', { name: 'No purchases yet' })).toBeVisible();
});

test('storage adapter persists across connections and rejects stale updates and deletes', async ({ page }) => {
  await page.goto('/');
  // Vite serves the actual TypeScript adapter to the test browser.
  const modulePath = '/src/storage/purchases.ts';
  const result = await page.evaluate(async path => {
    const { PurchaseDatabase, PurchaseConflict }: typeof import('../../src/storage/purchases') = await import(path);
    const database = new PurchaseDatabase('returnwindow-storage-test');
    const fields = { name: 'First', status: 'open', purchaseDate: '2026-01-01', returnStart: 'purchase' } as const;
    const id = await database.add(fields, '2026-01-01');
    const initial = await database.snapshot();
    database.close();

    const reopened = new PurchaseDatabase('returnwindow-storage-test');
    try {
      const persisted = await reopened.snapshot();
      await reopened.update(id, { ...fields, name: 'Updated' }, persisted.mutationToken);

      let staleUpdate = false;
      let staleDelete = false;
      try {
        await reopened.update(id, { ...fields, name: 'Stale' }, initial.mutationToken);
      } catch (error) {
        staleUpdate = error instanceof PurchaseConflict;
      }
      try {
        await reopened.remove(id, initial.mutationToken);
      } catch (error) {
        staleDelete = error instanceof PurchaseConflict;
      }
      const updated = await reopened.snapshot();

      await reopened.table('receipts').add({ id: 'receipt', purchaseId: id });
      const settings = reopened.table('settings');
      const fail = () => { throw new Error('Injected write failure'); };
      settings.hook('updating', fail);
      let failedDelete = false;
      try {
        await reopened.remove(id, updated.mutationToken);
      } catch {
        failedDelete = true;
      } finally {
        settings.hook('updating').unsubscribe(fail);
      }
      const afterFailure = await reopened.snapshot();
      const receiptsAfterFailure = await reopened.table('receipts').count();
      await reopened.remove(id, updated.mutationToken);
      return {
        persisted: persisted.purchases[0]?.name, staleUpdate, staleDelete, failedDelete,
        updated: updated.purchases[0]?.name, afterFailure: afterFailure.purchases[0]?.name,
        tokenUnchanged: updated.mutationToken === afterFailure.mutationToken, receiptsAfterFailure,
        remaining: (await reopened.snapshot()).purchases.length,
        remainingReceipts: await reopened.table('receipts').count(),
      };
    } finally {
      await reopened.delete();
    }
  }, modulePath);
  expect(result).toEqual({
    persisted: 'First', staleUpdate: true, staleDelete: true, failedDelete: true,
    updated: 'Updated', afterFailure: 'Updated', tokenUnchanged: true, receiptsAfterFailure: 1,
    remaining: 0, remainingReceipts: 0,
  });
});

test('dashboard and editor fit a small viewport and support keyboard dismissal', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  const add = page.getByRole('button', { name: 'Add purchase', exact: true });
  await expect(add).toBeEnabled();
  await add.focus();
  await expect(add).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Item name')).toBeFocused();
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(add).toBeFocused();
});


test('refreshes committed purchases across tabs and updates deadlines at local midnight', async ({ page, context }) => {
  await page.clock.install({ time: new Date(2026, 11, 4, 23, 59, 0) });
  const second = await context.newPage();
  await page.goto('/');
  await second.goto('/');
  await expect(page.getByRole('heading', { name: 'No purchases yet' })).toBeVisible();

  await second.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const dialog = second.getByRole('dialog');
  await dialog.getByLabel('Item name').fill('Desk lamp');
  await dialog.getByLabel('Return period (days)').fill('0');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();

  const library = page.getByRole('region', { name: 'Purchases', exact: true });
  await expect(library.getByRole('listitem').getByText('Last day')).toBeVisible();
  await page.clock.fastForward(60_000);
  await expect(library.getByRole('listitem').getByText('Expired')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Expired returns' }).getByRole('button', { name: 'Desk lamp' })).toBeVisible();
});

test('section links support keyboard navigation and metrics track the full library', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  const metrics = page.locator('.overview-metrics');
  await expect(metrics.locator('dd')).toHaveText(['0', '0', '0']);
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name').fill('Test purchase');
  await dialog.getByLabel('Return period (days)').fill('0');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(metrics.locator('dd')).toHaveText(['1', '1', '0']);

  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  for (const section of ['Purchases', 'Data & Storage', 'Overview']) {
    const link = nav.getByRole('link', { name: section });
    await link.focus();
    await link.press('Enter');
    await expect(page.getByRole('heading', { name: section, exact: true })).toBeFocused();
  }

  await page.getByLabel('Search purchases').fill('No matching name');
  await expect(page.getByRole('heading', { name: 'No matching purchases' })).toBeVisible();
  await expect(metrics.locator('dd')).toHaveText(['1', '1', '0']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
