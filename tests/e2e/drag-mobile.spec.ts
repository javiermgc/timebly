import { expect, test, type Page } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

test.beforeEach(async ({ request, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  await seed(request, MOCK_DAY);
});

async function touches(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  return send;
}

test('long-press drags a box to a new time', async ({ page }) => {
  await open(page);
  const row = page.locator('.tl .row', { hasText: 'Llamar al dentista' });
  await row.scrollIntoViewIfNeeded();
  const r = (await row.locator('.bd').boundingBox())!;
  const x = r.x + 20;
  let y = r.y + 10;
  const touch = await touches(page);
  await touch('touchStart', x, y);
  await page.waitForTimeout(500);
  await expect(page.locator('.tl')).toHaveClass(/exp/);
  const fly = page.locator('.row.fly .tm');
  await expect(fly).toBeVisible();
  await page.waitForTimeout(600); // gaps finish opening
  for (let i = 0; i < 80 && (await fly.textContent()) !== '18:00'; i++) {
    y += 4;
    await touch('touchMove', x, y);
  }
  await expect(fly).toHaveText('18:00');
  await touch('touchEnd');
  await expect(page.locator('#toast')).toContainText('«Llamar al dentista» · 18:00–18:30');
  await expect(row.locator('small')).toContainText('18:00–18:30');
  await expect(page.locator('.row.fly')).toHaveCount(0);
  await expect(page.locator('.tl')).not.toHaveClass(/exp|settle/);
});

test('a short press followed by a scroll does not drag', async ({ page }) => {
  await open(page);
  const row = page.locator('.tl .row', { hasText: 'Comer sin pantallas' });
  await row.scrollIntoViewIfNeeded();
  const r = (await row.locator('.bd').boundingBox())!;
  const touch = await touches(page);
  await touch('touchStart', r.x + 20, r.y + 10);
  await page.waitForTimeout(200);
  for (let i = 1; i <= 6; i++) await touch('touchMove', r.x + 20, r.y + 10 - i * 20);
  await touch('touchEnd');
  await page.waitForTimeout(500);
  await expect(page.locator('.row.fly')).toHaveCount(0);
  await expect(page.locator('.tl')).not.toHaveClass(/exp/);
  await expect(row.locator('small')).toContainText('13:30–14:30');
});
