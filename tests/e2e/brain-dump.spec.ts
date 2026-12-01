import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

const goDump = async (page: import('@playwright/test').Page, isMobile: boolean) => {
  if (isMobile) await page.locator('.tb').getByRole('button', { name: 'Brain dump' }).click();
};

test('add, star with limit, delete and undo', async ({ page, isMobile }) => {
  await open(page);
  await goDump(page, isMobile);
  // Wait for the first pull, so the local check sees the three seeded priorities.
  await expect(page.locator('.dw', { hasText: 'Leer 20 páginas' })).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Nueva tarea' });
  await input.fill('Comprar pan');
  await input.press('Enter');
  const row = page.locator('.dw', { hasText: 'Comprar pan' });
  await expect(row.getByRole('button', { name: 'Dar caja' })).toBeVisible();
  await expect(input).toHaveValue('');

  await row.getByRole('button', { name: 'Prioridad' }).click();
  await expect(page.locator('#toast')).toHaveText('Ya tienes 3 prioridades. Quita una primero.');

  if (isMobile) await row.locator('.tt').click();
  else await row.getByRole('button', { name: 'Editar' }).click({ force: true });
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.locator('#toast')).toContainText('«Comprar pan» descartada');
  await expect(row).toHaveCount(0);
  await page.locator('#toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.dw', { hasText: 'Comprar pan' })).toHaveCount(1);
});

test('mobile swipe reveals Mañana and Eliminar', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await open(page);
  await goDump(page, true);
  const row = page.locator('.dw', { hasText: 'Leer 20 páginas' });
  await row.scrollIntoViewIfNeeded();
  const box = (await row.locator('.tt').boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const y = box.y + box.height / 2;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', box.x + box.width - 5);
  for (let i = 1; i <= 8; i++) await touch('touchMove', box.x + box.width - 5 - (i * (box.width + 55)) / 8);
  await touch('touchEnd', 0);
  await expect(row.locator('.dr')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, -150, 0)');
  await row.getByRole('button', { name: 'Mañana' }).click();
  await expect(page.locator('#toast')).toContainText('«Leer 20 páginas» pasa al miércoles 2');
  await expect(row).toHaveCount(0);
});

test('edit sheet checks durations against the next box', async ({ page, isMobile }) => {
  await open(page);
  await goDump(page, isMobile);
  const rev = page.locator('.dw', { hasText: 'Revisión de diseño con el equipo' });
  if (isMobile) await rev.locator('.tt').click();
  else await rev.getByRole('button', { name: 'Editar' }).click({ force: true });
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: '1,5 h' }).click();
  await expect(page.locator('#toast')).toHaveText('Con 1,5 h se solaparía con «Escribir el post del blog».');
  await expect(sheet.getByRole('button', { name: '1 h', exact: true })).toHaveClass(/on/);
  await sheet.getByLabel('Nombre').fill('Revisión de diseño');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('#toast')).toHaveText('Tarea guardada');
  await expect(page.locator('.dw .tt', { hasText: 'Revisión de diseño' })).toHaveText('Revisión de diseño');
});

test('desktop double-click rename persists after reload', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop only');
  await open(page);
  const title = page.locator('.dw .tt', { hasText: 'Ordenar el escritorio' });
  await title.dblclick();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Ordenar la mesa');
  await page.keyboard.press('Enter');
  await expect(page.locator('.dw .tt', { hasText: 'Ordenar la mesa' })).toHaveCount(1);
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.locator('.dw .tt', { hasText: 'Ordenar la mesa' })).toHaveCount(1);
});
