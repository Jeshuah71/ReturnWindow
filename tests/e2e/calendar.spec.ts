import { expect, test, type Page } from '@playwright/test';

test.use({ timezoneId: 'America/Los_Angeles' });

async function addPurchase(page: Page, name: string) {
  await page.getByRole('button', { name: 'Add purchase', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Item name').fill(name);
  await dialog.getByLabel('Retailer').fill('Market, West');
  await dialog.getByLabel('Return period (days)').fill('0');
  await dialog.getByLabel('Duration (months)').fill('12');
  await dialog.getByLabel('Notes').fill('Private purchase note');
  await dialog.getByRole('button', { name: 'Save purchase' }).click();
  await expect(dialog).toBeHidden();
}

async function downloadCalendar(page: Page) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download .ics' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('returnwindow-reminders.ics');
  const decoder = new TextDecoder();
  let text = '';
  for await (const chunk of await download.createReadStream()) text += decoder.decode(chunk, { stream: true });
  return (text + decoder.decode()).replace(/\r\n /g, '');
}

test('confirms individual and unfiltered bulk calendar downloads', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-21T03:00:00Z'));
  await page.goto('/');
  await addPurchase(page, 'Camera');
  await addPurchase(page, 'Lens');
  await page.getByRole('button', { name: 'Edit Lens' }).click();
  await page.getByRole('dialog').getByLabel('Purchase status').selectOption('kept');
  await page.getByRole('button', { name: 'Save purchase' }).click();
  await expect(page.getByText('Purchase updated.')).toBeVisible();

  const trigger = page.getByRole('button', { name: 'Export reminders for Camera' });
  const dialog = page.getByRole('dialog', { name: 'Export calendar reminders?' });
  const downloads: string[] = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  await trigger.focus();
  await trigger.press('Enter');
  await expect(dialog.getByText('Export reminders for Camera.')).toBeVisible();
  await expect(dialog.getByText(/includes item and retailer names/)).toBeVisible();
  await expect(dialog.getByText(/Your calendar controls imported events and notifications/)).toContainText(
    'ReturnWindow never updates or removes imported events when a purchase’s dates or status change or when a purchase is deleted',
  );
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  expect(downloads).toEqual([]);

  await trigger.click();
  const single = await downloadCalendar(page);
  await expect(trigger).toBeFocused();
  expect(single.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(single).toContain('DTSTART;VALUE=DATE:20260320\r\nSUMMARY:Return deadline — Camera (Market\\, West)');
  expect(single).toContain('DTSTART;VALUE=DATE:20270320\r\nSUMMARY:Warranty expiration — Camera');
  expect(single).toContain('TRIGGER:-P3D\r\n');
  expect(single).toContain('TRIGGER:-P1D\r\n');
  expect(single).not.toContain('Private purchase note');
  expect(single).not.toContain('Lens');

  await page.getByLabel('Search purchases').fill('Camera');
  await expect(page.getByRole('heading', { name: 'Lens' })).toBeHidden();
  await page.getByRole('button', { name: 'Export all reminders' }).click();
  const bulk = await downloadCalendar(page);
  expect(bulk.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(bulk).toContain('SUMMARY:Warranty expiration — Lens');
  expect(bulk).not.toContain('SUMMARY:Return deadline — Lens');
  for (const uid of single.match(/^UID:.*$/gm) ?? []) expect(bulk).toContain(uid);
});

test('reports an empty export without downloading a file on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  const downloads: string[] = [];
  page.on('download', download => downloads.push(download.suggestedFilename()));
  const trigger = page.getByRole('button', { name: 'Export all reminders' });
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  await dialog.getByRole('button', { name: 'Download .ics' }).click();
  await expect(page.getByText('There are no eligible deadlines to export.')).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(downloads).toEqual([]);
});
