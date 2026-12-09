import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

test('give a box from the brain dump', async ({ page, isMobile }) => {
  await open(page);
  if (isMobile) await page.locator('.tb').getByRole('button', { name: 'Brain dump' }).click();
  const row = page.locator('.dw', { hasText: 'Leer 20 páginas' });
  await row.getByRole('button', { name: 'Dar caja' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('h4')).toHaveText('Dar caja a «Leer 20 páginas»');
  await sheet.getByRole('button', { name: '12:00–13:00' }).click();
  await expect(page.locator('#toast')).toHaveText('«Leer 20 páginas» tiene caja a las 12:00');
  await expect(sheet).toHaveCount(0);
  await expect(row.locator('.dr')).toHaveClass(/bx/);
  await expect(row.locator('.chip')).toContainText('12:00');
});

test('give a 15-minute box', async ({ page, isMobile }) => {
  await open(page);
  if (isMobile) await page.locator('.tb').getByRole('button', { name: 'Brain dump' }).click();
  const row = page.locator('.dw', { hasText: 'Leer 20 páginas' });
  await row.getByRole('button', { name: 'Dar caja' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: '15 min', exact: true }).click();
  await sheet.getByRole('button', { name: '12:15–12:30' }).click();
  await expect(page.locator('#toast')).toHaveText('«Leer 20 páginas» tiene caja a las 12:15');
  await expect(row.locator('.chip')).toContainText('12:15');
});

test('custom time that overlaps is refused', async ({ page, isMobile }) => {
  await open(page);
  if (isMobile) await page.locator('.tb').getByRole('button', { name: 'Brain dump' }).click();
  await page
    .locator('.dw', { hasText: 'Ordenar el escritorio' })
    .getByRole('button', { name: 'Dar caja' })
    .click();
  const sheet = page.getByRole('dialog');
  await sheet.getByLabel('Hora de inicio').fill('11:30');
  await sheet.getByRole('button', { name: 'Asignar 1 h' }).click();
  await expect(page.locator('#toast')).toHaveText('Se solapa con «Escribir el post del blog» (11:00–12:00).');
  await expect(sheet).toBeVisible();
});
