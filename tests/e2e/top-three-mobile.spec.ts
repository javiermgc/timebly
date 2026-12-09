import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await seed(request, MOCK_DAY);
});

test('the Top 3 collapses to a summary and stays collapsed after a reload', async ({ page }) => {
  await open(page);
  const header = page.getByRole('button', { name: /Top 3 de hoy/ });
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  await expect(header).toContainText('1/3');
  await expect(page.locator('.t3 .tr')).toHaveCount(3);

  await header.click();
  const summary = page.locator('.t3s');
  await expect(summary).toHaveAttribute('aria-expanded', 'false');
  await expect(summary).toContainText('Top 3 · 1/3 hechas');
  await expect(summary).toContainText('Siguiente: Escribir el post del blog · 11:00');
  await expect(page.locator('.t3 .tr')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('.t3s')).toHaveAttribute('aria-expanded', 'false');

  await page.locator('.t3s').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Top 3 de hoy/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.t3 .tr')).toHaveCount(3);
});
