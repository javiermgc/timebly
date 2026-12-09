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

test('mobile week strip offers a way back to today once it scrolls out of view', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'mobile layout');
  await open(page);
  const back = page.getByRole('button', { name: 'Volver a hoy, Martes 1' });
  await expect(back).toBeHidden();

  // Scroll forward: today is now behind, on the left.
  await page.locator('.week').evaluate((el) => (el.scrollLeft += 900));
  await expect(back).toBeVisible();
  await expect(back).toHaveClass(/left/);
  await back.click();
  await expect(back).toBeHidden();
  await expect(page.getByRole('button', { name: 'Martes 1', exact: true })).toBeInViewport();

  // Pick a day in the next month and scroll further: today is out of the strip range, still on the left.
  await page.getByRole('button', { name: 'Diciembre 2026' }).click();
  await page.locator('.dgr button', { hasText: /^31$/ }).click();
  await expect(page.locator('.hd h2')).toHaveText('Jueves 31');
  await page.locator('.week').evaluate((el) => (el.scrollLeft += 600));
  await back.click();
  await expect(page.locator('.hd h2')).toHaveText('Martes 1');
  await expect(back).toBeHidden();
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
