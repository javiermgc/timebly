import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

test('narrowing the day unboxes what no longer fits, with undo', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const sheet = page.getByRole('dialog');
  const more = sheet.getByRole('button', { name: 'Empieza el día: más' });
  await expect(sheet.locator('.stp output').first()).toHaveText('05:00');
  // Three quick taps add up even before the first one is saved.
  await more.click();
  await more.click();
  await more.click();
  await expect(sheet.locator('.stp output').first()).toHaveText('08:00');
  await expect(page.locator('#toast')).toHaveText(
    /«Rutina de mañana» queda fuera de 08:00–24:00 y vuelve al brain dump/,
  );
  await page.locator('#toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect(sheet.locator('.stp output').first()).toHaveText('07:00');
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('.tr', { hasText: 'Propuesta para el cliente' })).toBeVisible();
});

test('export downloads the CSV', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: /Exportar mis datos/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('timebly.csv');
  const text = await readFile(await download.path(), 'utf8');
  expect(text.split('\r\n')[0]).toBe('date,title,start,end,duration_min,done,top,carried');
  await expect(page.getByRole('dialog')).toContainText(/Timebly 1\.0\.0/);
});

test('settings scroll inside the sheet with the header pinned', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 480 });
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const sheet = page.getByRole('dialog');
  const scroller = sheet.locator('.shsc');
  const close = sheet.getByRole('button', { name: 'Cerrar' });
  const version = sheet.getByText(/Timebly 1\.0\.0/);
  await expect(close).toBeInViewport();
  await expect(version).not.toBeInViewport();
  // Vaul turns touch scrolling off on the drawer, so the scroller has to allow it again.
  await expect(scroller).toHaveCSS('touch-action', 'pan-y');
  if (isMobile) {
    // Headless Chromium can't synthesise a touch scroll; touch-action above covers what blocked it.
    await version.scrollIntoViewIfNeeded();
  } else {
    const box = (await scroller.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 2000);
  }
  await expect(version).toBeInViewport();
  await expect(close).toBeInViewport();
  expect(await page.evaluate('document.scrollingElement.scrollTop')).toBe(0);
});

test('week start and 12-hour clock apply right away', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Domingo' }).click();
  await sheet.getByRole('button', { name: /^12 h/ }).click();
  await expect(sheet.locator('.stp output').first()).toHaveText('5:00 a. m.');
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('body')).toContainText('1:30 p. m.');
  await expect(page.locator('body')).not.toContainText('13:30');

  await page.locator('.mpb:visible, .dsel:visible').first().click();
  const picker = page.getByRole('dialog', { name: 'Elegir fecha' });
  await expect(picker.locator('.dgr > span').first()).toHaveText('D');
  await expect(picker.locator('.dgr > i')).toHaveCount(2); // 1 Dec 2026 is a Tuesday

  // Both settings survive a reload.
  await page.reload();
  await expect(page.locator('body')).toContainText('1:30 p. m.');
});
