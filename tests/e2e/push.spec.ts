import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'settings flow is the same on both layouts');
  await seed(request, MOCK_DAY);
});

test('turning a notification on subscribes this device; turning both off unsubscribes it', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['notifications']);
  // Headless Chromium has no push service: stand in for the browser's subscription.
  await page.addInitScript(`
    const fake = {
      endpoint: 'https://push.example.com/e2e',
      toJSON: () => ({ endpoint: 'https://push.example.com/e2e', keys: { p256dh: 'BKey', auth: 'auth' } }),
      unsubscribe: async () => true,
    };
    let current = null;
    PushManager.prototype.subscribe = async () => (current = fake);
    PushManager.prototype.getSubscription = async () => current;
  `);
  await open(page);
  await page.evaluate('navigator.serviceWorker.ready.then(() => true)');
  await page.getByRole('button', { name: 'Ajustes' }).click();
  const sheet = page.getByRole('dialog');
  const boxes = sheet.getByRole('switch', { name: /Aviso al empezar cada caja/ });
  const review = sheet.getByRole('switch', { name: /Recordatorio de la review/ });

  // Settings default to on (they sync across devices), but this device is not subscribed yet.
  await boxes.click();
  await expect(boxes).toHaveAttribute('aria-checked', 'false');
  const put = page.waitForRequest((r) => r.url().endsWith('/api/push/subscription') && r.method() === 'PUT');
  await boxes.click();
  expect((await put).postDataJSON()).toMatchObject({
    subscription: { endpoint: 'https://push.example.com/e2e' },
    tz: 'Europe/Madrid',
  });
  await expect(boxes).toHaveAttribute('aria-checked', 'true');

  // Both off: the device unsubscribes.
  await review.click();
  await expect(review).toHaveAttribute('aria-checked', 'false');
  await expect(sheet.getByText('Hora del recordatorio')).toHaveCount(0);
  const del = page.waitForRequest(
    (r) => r.url().endsWith('/api/push/subscription') && r.method() === 'DELETE',
  );
  await boxes.click();
  expect((await del).postDataJSON()).toEqual({ endpoint: 'https://push.example.com/e2e' });
});

test('a blocked permission explains what to do and leaves the toggle off', async ({ page }) => {
  await page.addInitScript(`Notification.requestPermission = async () => 'denied';`);
  await open(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  const sheet = page.getByRole('dialog');
  const boxes = sheet.getByRole('switch', { name: /Aviso al empezar cada caja/ });
  await boxes.click(); // on → off (no permission needed)
  await expect(boxes).toHaveAttribute('aria-checked', 'false');
  await boxes.click(); // off → on: denied
  await expect(page.locator('#toast')).toHaveText(
    'Los avisos están bloqueados. Actívalos en los ajustes del navegador.',
  );
  await expect(boxes).toHaveAttribute('aria-checked', 'false');
});
