import { expect, test, type Page } from '@playwright/test';
import { MOCK_DAY, seed } from './helpers.ts';

// Records what the app plays: oscillator start frequencies ('s') and vibration patterns ('v').
const RECORDER = `
  window.__cues = [];
  navigator.vibrate = (p) => (window.__cues.push(['v', p]), true);
  window.AudioContext = class {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume() { return Promise.resolve(); }
    createGain() {
      return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n) => n };
    }
    createOscillator() {
      const o = {
        f: 0,
        frequency: { setValueAtTime: (f) => (o.f = f), exponentialRampToValueAtTime() {} },
        connect: (n) => n,
        start: () => window.__cues.push(['s', o.f]),
        stop() {},
      };
      return o;
    }
  };
`;

const cues = (page: Page) => page.evaluate<[string, unknown][]>('window.__cues.splice(0)');

test.beforeEach(async ({ request }) => {
  await seed(request, MOCK_DAY);
});

test('completing a box and reaching a box start give feedback; both can be turned off', async ({ page }) => {
  await page.addInitScript({ content: RECORDER });
  await page.clock.install({ time: new Date('2026-12-01T10:59:40+01:00') });
  await page.goto('/');

  const done = page.locator('.tr', { hasText: 'Facturas de noviembre' }).getByRole('button', {
    name: 'Marcar hecha',
  });
  await done.click();
  await expect(page.locator('.tr', { hasText: 'Facturas de noviembre' })).toHaveClass(/dn/);
  await expect
    .poll(() => cues(page))
    .toEqual([
      ['s', 523],
      ['s', 659],
      ['s', 784],
      ['v', 30],
    ]);

  // «Escribir el post del blog» starts at 11:00.
  await page.clock.fastForward(30_000);
  await expect
    .poll(() => cues(page))
    .toEqual([
      ['s', 440],
      ['v', 25],
    ]);

  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('switch', { name: /Sonidos/ }).click();
  await sheet.getByRole('switch', { name: /Vibración/ }).click();
  await sheet.getByRole('button', { name: 'Cerrar' }).click();
  await page
    .locator('.tr', { hasText: 'Escribir el post del blog' })
    .getByRole('button', { name: 'Marcar hecha' })
    .click();
  await expect(page.locator('.tr', { hasText: 'Escribir el post del blog' })).toHaveClass(/dn/);
  expect(await cues(page)).toEqual([]);

  await page.reload();
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
  await expect(page.getByRole('switch', { name: /Sonidos/ })).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByRole('switch', { name: /Vibración/ })).toHaveAttribute('aria-checked', 'false');
});
