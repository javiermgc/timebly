import { devices, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { NOW, open } from './helpers.ts';

export interface Device {
  ctx: BrowserContext;
  page: Page;
}

const ctxOpts = { timezoneId: 'Europe/Madrid', locale: 'es-ES', baseURL: 'http://127.0.0.1:8137' };

/**
 * Opens the app on a phone (Pixel 7) and a desktop (1280×800) against the same server and waits for the
 * first pull. Both fake clocks show the same time: the second one starts later by the time already elapsed.
 */
export async function twoDevices(browser: Browser): Promise<{ phone: Device; desk: Device }> {
  const t0 = Date.now();
  const make = async (opts: object): Promise<Device> => {
    const ctx = await browser.newContext({ ...opts, ...ctxOpts });
    const page = await ctx.newPage();
    await open(page, new Date(NOW.getTime() + (Date.now() - t0)));
    await expect(page.locator('.tr', { hasText: 'Escribir el post del blog' })).toBeVisible();
    return { ctx, page };
  };
  const phone = await make({ ...devices['Pixel 7'] });
  const desk = await make({ viewport: { width: 1280, height: 800 } });
  return { phone, desk };
}

export const tab = (page: Page, name: 'Hoy' | 'Brain dump' | 'Review') =>
  page.locator('.tb').getByRole('button', { name, exact: true }).click();

export async function offline(d: Device) {
  await d.ctx.setOffline(true);
}

export async function online(d: Device) {
  await d.ctx.setOffline(false);
}
