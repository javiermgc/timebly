import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test('manifest and icons are served', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m).toMatchObject({ name: 'Timebly', short_name: 'Timebly', display: 'standalone', start_url: '/' });
  expect(m.icons).toHaveLength(3);
  for (const i of m.icons) expect((await request.get(i.src)).status()).toBe(200);
  expect((await request.get('/apple-touch-icon.png')).status()).toBe(200);
});

test('works offline after the first visit', async ({ page, context, request }) => {
  await seed(request, MOCK_DAY);
  await open(page);
  await expect(page.locator('.tr', { hasText: 'Escribir el post del blog' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h2').first()).toHaveText(/Martes 1/);
  await expect(page.locator('.tr', { hasText: 'Escribir el post del blog' })).toBeVisible();

  const isMobile = (page.viewportSize()?.width ?? 1000) < 761;
  if (isMobile) await page.locator('.tb').getByRole('button', { name: 'Brain dump', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Nueva tarea' });
  await input.fill('Comprar pan');
  await input.press('Enter');
  await expect(page.locator('.dw', { hasText: 'Comprar pan' })).toBeVisible();
  await expect(page.locator('.sync')).toContainText('Sin conexión · 1 cambio pendiente');
  await context.setOffline(false);
});
