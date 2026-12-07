import { expect, test, type Page } from '@playwright/test';
import { open, seed } from './helpers.ts';

const PENDING = [
  { title: 'Hoy toca', date: '2026-12-01', startMin: 600, lengthMin: 60 },
  { title: 'Hecha hoy', date: '2026-12-01', done: true },
  { title: 'Pendiente de ayer', date: '2026-11-30', startMin: 720, lengthMin: 30 },
  { title: 'Viejo uno', date: '2026-11-27' },
  { title: 'Viejo dos', date: '2026-11-27' },
];

const goTab = async (page: Page, isMobile: boolean, name: string) => {
  if (isMobile) await page.locator('.tb').getByRole('button', { name }).click();
};

test('day review moves undone tasks to the next day', async ({ page, request, isMobile }) => {
  await seed(request, PENDING.slice(0, 2));
  await open(page);
  await goTab(page, isMobile, 'Review');
  await expect(page.locator('.meter p')).toHaveText('1 de 2 tareas hechas');
  await page.getByRole('button', { name: 'Pasar 1 tarea al miércoles 2' }).click();
  await expect(page.locator('#toast')).toContainText('1 tarea pasa al brain dump del miércoles 2');
  await expect(page.getByText('Día al día')).toBeVisible();
  await page.locator('#toast').getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.locator('.meter p')).toHaveText('1 de 2 tareas hechas');
});

test('pending review: nothing moves by itself, the user decides', async ({ page, request, isMobile }) => {
  await seed(request, PENDING);
  await open(page);
  const banner = page.locator('.pend');
  await expect(banner).toContainText('2 días sin review');
  await expect(banner).toContainText('3 tareas sin cerrar · Revisar ahora (1 min)');
  await goTab(page, isMobile, 'Brain dump');
  await expect(page.locator('.dw')).toHaveCount(2);
  await goTab(page, isMobile, 'Hoy');

  await banner.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.locator('h4')).toHaveText('2 días sin review');
  await sheet.locator('.qr', { hasText: 'Pendiente de ayer' }).getByRole('button', { name: 'Hoy' }).click();
  await expect(banner).toContainText('2 tareas sin cerrar');
  await sheet.getByRole('button', { name: 'Pasar las 2 a hoy' }).click();
  await expect(sheet.locator('h4')).toHaveText('Todo al día');
  await expect(banner).toHaveCount(0);
  await page.locator('#toast').getByRole('button', { name: 'Deshacer' }).click();
  // Only 27 November is left without review ("Pendiente de ayer" already moved to today).
  await expect(banner).toContainText('El viernes 27 quedó sin review');
  await expect(sheet.locator('h4')).toHaveText('Review del viernes 27');
  await sheet.locator('.qr', { hasText: 'Viejo uno' }).getByRole('button', { name: 'Hoy' }).click();
  await sheet.getByRole('button', { name: 'Más tarde' }).click();

  await goTab(page, isMobile, 'Brain dump');
  await expect(page.locator('.dw', { hasText: 'Pendiente de ayer' })).toContainText('↻ de ayer');
  await expect(page.locator('.dw', { hasText: 'Viejo uno' })).toContainText('↻ de hace 4 días');
});

test('the day rolls over without a reload', async ({ page, request }) => {
  await seed(request, PENDING.slice(0, 2));
  await open(page);
  await expect(page.locator('.pend')).toHaveCount(0);
  await page.clock.fastForward('13:40:30'); // → 2026-12-02 00:00:50
  await expect(page.locator('h2').first()).toHaveText(/Miércoles 2/);
  await expect(page.locator('.pend')).toContainText('Ayer quedó sin review');
  await expect(page.locator('.pend')).toContainText('1 tarea sin cerrar');
});

test('an empty day invites to open the brain dump', async ({ page, request, isMobile }) => {
  test.skip(!isMobile, 'mobile Today view');
  await seed(request, []);
  await open(page);
  await expect(page.getByText('Día en blanco')).toBeVisible();
  await page.getByRole('button', { name: /Abrir/ }).click();
  await expect(page.getByRole('textbox', { name: 'Nueva tarea' })).toBeFocused();
});
