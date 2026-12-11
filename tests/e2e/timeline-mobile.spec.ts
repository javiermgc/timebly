import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await seed(request, MOCK_DAY);
});

test('proportional timeline with the now-marker', async ({ page }) => {
  await open(page);
  const live = page.locator('.tl .row', { hasText: 'Revisión de diseño con el equipo' });
  await expect(live).toHaveClass(/live/);
  await expect(live.locator('.ah')).toHaveText(' · Ahora');
  await expect(page.locator('.tl .ntag')).toHaveText('10:20');

  const facturas = page.locator('.tl .row', { hasText: 'Facturas de noviembre' });
  expect((await facturas.boundingBox())!.height).toBeCloseTo(90 * 4.8, 0);
  await page.getByRole('button', { name: 'Compacta' }).click();
  await expect(facturas).toHaveCSS('min-height', '72px');
  expect((await facturas.boundingBox())!.height).toBeCloseTo(72, 0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Compacta' })).toHaveAttribute('aria-pressed', 'true');
});

test('tapping a free gap opens the fill sheet', async ({ page }) => {
  await open(page);
  await page.locator('.tl .gap', { hasText: 'Libre · 12:00–13:30' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('h4')).toHaveText('¿Qué va a las 12:00?');
  await expect(sheet).toContainText('Hueco de hasta 1,5 h');
  await sheet.getByRole('button', { name: /Leer 20 páginas/ }).click();
  await expect(page.locator('#toast')).toHaveText('«Leer 20 páginas» tiene caja a las 12:00');
  await expect(page.locator('.tl .row', { hasText: 'Leer 20 páginas' })).toContainText('12:00–13:00');
});

test('the carried label gets its own line under the title, even with the 12-hour clock', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: /^12 h/ }).click();
  await sheet.getByRole('button', { name: 'Cerrar' }).click();

  const row = page.locator('.tl .row', { hasText: 'Llamar al dentista' });
  await expect(row.locator('.bd small')).toContainText('5:00 p. m.–5:30 p. m.');
  await expect(row.locator('.bd small')).not.toContainText('ayer');
  const label = row.locator('.cy');
  await expect(label).toHaveText('↻ De ayer');

  const title = (await row.locator('.et').boundingBox())!;
  const box = (await label.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
  // Not clipped: the text fits in its box.
  expect(await label.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});
