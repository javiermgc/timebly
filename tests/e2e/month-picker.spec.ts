import { expect, test } from '@playwright/test';
import { MOCK_DAY, open, seed } from './helpers.ts';

interface Offset {
  day: string;
  dx: number;
  dy: number;
}

/**
 * For each day in the open month picker, how far the centre of the day number's glyph box sits from the centre
 * of its button. Written as a string so the node typecheck does not need DOM types.
 */
const DAY_NUMBER_OFFSETS = `[...document.querySelectorAll('.dgr button')].map((b) => {
  const r = b.getBoundingClientRect();
  const range = document.createRange();
  range.selectNodeContents([...b.childNodes].find((n) => n.nodeType === 3));
  const t = range.getBoundingClientRect();
  return {
    day: b.textContent,
    dx: t.left + t.width / 2 - (r.left + r.width / 2),
    dy: t.top + t.height / 2 - (r.top + r.height / 2),
  };
})`;

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

test('day numbers are centred in their circles, with or without a dot', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop layout');
  await open(page);
  await page.getByRole('button', { name: 'Diciembre 2026' }).click();
  const picker = page.getByRole('dialog', { name: 'Elegir fecha' });
  // Today (the 1st) is selected and has tasks, so it carries the dot.
  await expect(picker.locator('.dgr button.on.cur em')).toBeVisible();
  await expect(picker.locator('.dgr button', { hasText: /^2$/ }).locator('em')).toHaveCount(0);

  const offsets = await page.evaluate<Offset[]>(DAY_NUMBER_OFFSETS);
  expect(offsets.length).toBe(31);
  for (const o of offsets) {
    expect(Math.abs(o.dx), `day ${o.day} horizontal offset`).toBeLessThanOrEqual(1);
    expect(Math.abs(o.dy), `day ${o.day} vertical offset`).toBeLessThanOrEqual(1);
  }
});
