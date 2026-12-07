import { expect, test, type Page } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request, isMobile }) => {
  test.skip(isMobile, 'desktop only');
  await seed(request, MOCK_DAY);
});

const box = (page: Page, title: string) => page.locator('.gb', { hasText: title });

/** Presses at `from` (relative to the element's top-left) and moves `dy` px down in steps. */
async function drag(page: Page, el: import('@playwright/test').Locator, dy: number, fromBottom = false) {
  await el.scrollIntoViewIfNeeded();
  const r = (await el.boundingBox())!;
  const x = r.x + r.width / 2;
  const y = fromBottom ? r.y + r.height - 3 : r.y + 30;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + dy / 2, { steps: 4 });
  await page.mouse.move(x, y + dy, { steps: 4 });
  await page.mouse.up();
}

test('move a box, undo, and resize it', async ({ page }) => {
  await open(page);
  const gym = box(page, 'Gimnasio');
  await expect(gym).toBeVisible();
  await drag(page, gym, 60);
  await expect(page.locator('#toast')).toContainText('«Gimnasio» · 19:30–20:30');
  await expect(gym.locator('small')).toHaveText('19:30–20:30');
  await page.locator('#toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect(gym.locator('small')).toHaveText('19:00–20:00');

  await drag(page, gym, 60, true);
  await expect(page.locator('#toast')).toContainText('«Gimnasio» · 19:00–20:30');
  await expect(gym.locator('small')).toHaveText('19:00–20:30');
});

test('moving onto another box reverts with a notice', async ({ page }) => {
  await open(page);
  const rev = box(page, 'Revisión de diseño con el equipo');
  await drag(page, rev, 60);
  await expect(page.locator('#toast')).toHaveText(
    'Se solaparía con «Escribir el post del blog». La caja vuelve a su sitio.',
  );
  await expect(rev.locator('small')).toHaveText('10:00–11:00');
});

test('drop a brain dump task onto the grid', async ({ page }) => {
  await open(page);
  const leer = page.locator('.dw', { hasText: 'Leer 20 páginas' });
  await leer.dragTo(box(page, 'Facturas de noviembre'), { targetPosition: { x: 200, y: 10 } });
  await expect(page.locator('#toast')).toHaveText('Se solaparía con «Facturas de noviembre».');
  await expect(box(page, 'Leer 20 páginas')).toHaveCount(0);

  await leer.dragTo(page.getByRole('button', { name: 'Hueco 16:30' }));
  await expect(page.locator('#toast')).toContainText('«Leer 20 páginas» tiene caja a las 16:30');
  await expect(box(page, 'Leer 20 páginas').locator('small')).toHaveText('16:30–17:00');
  await expect(leer.locator('.dr')).toHaveClass(/bx/);
});

test('clicking the left strip of a box does not offer to create one on top of it', async ({ page }) => {
  await open(page);
  const rev = box(page, 'Revisión de diseño con el equipo'); // 10:00–11:00
  await rev.scrollIntoViewIfNeeded();
  const r = (await rev.boundingBox())!;
  const grid = (await page.locator('.tg').boundingBox())!;
  // The time gutter to the left of the box, at the height of its middle.
  const x = grid.x + (r.x - grid.x) / 2;
  const y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
  await page.mouse.click(x, y);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hueco 10:30' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Hueco 11:00' })).toHaveCount(0); // «Escribir el post del blog»

  // A free slot still works.
  await page.getByRole('button', { name: 'Hueco 16:30' }).click();
  await expect(page.getByRole('dialog')).toContainText('¿Qué va a las 16:30?');
});
