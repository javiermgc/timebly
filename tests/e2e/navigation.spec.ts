import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

test('mobile header, week strip and tabs', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile layout');
  await open(page);
  await expect(page.locator('.hd small')).toHaveText('Diciembre 2026 · Hoy');
  await expect(page.locator('.hd h2')).toHaveText('Martes 1');
  await expect(page.locator('.ring span')).toHaveText('2/8');
  await page.getByRole('button', { name: 'Miércoles 2', exact: true }).click();
  await expect(page.locator('.hd small')).toHaveText('Diciembre 2026 · Mañana');
  await page.getByRole('button', { name: 'Brain dump', exact: true }).click();
  await expect(page.locator('.hd h2')).toHaveText('Brain dump');
});

test('desktop keyboard and "Hoy" button', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  await open(page);
  await expect(page.locator('.dtitle h2')).toHaveText('Martes 1');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.dtitle h2')).toHaveText('Miércoles 2');
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await expect(page.locator('.dtitle h2')).toHaveText('Miércoles 9');
  await page.getByRole('button', { name: 'Hoy', exact: true }).click();
  await expect(page.locator('.dtitle h2')).toHaveText('Martes 1');
  await page.getByRole('button', { name: 'Diciembre 2026' }).click();
  await page.locator('.dgr button', { hasText: /^24$/ }).click();
  await expect(page.locator('.dtitle h2')).toHaveText('Jueves 24');
});
