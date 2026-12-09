import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { Hlc } from '../../src/shared/hlc.ts';
import { MOCK_DAY, NOW, open, seed } from './helpers.ts';

const LIVE = MOCK_DAY.length;

/** The brain dump row of a task; on mobile the brain dump has its own tab. */
async function dumpRow(page: Page, title: string) {
  if (test.info().project.name === 'mobile') {
    await page.locator('.tb').getByRole('button', { name: 'Brain dump' }).click();
  }
  return page.locator('.dw', { hasText: title });
}

/** Settings open from the day header, which on mobile is on the "Hoy" tab. */
async function openSettings(page: Page) {
  if (test.info().project.name === 'mobile') {
    await page.locator('.tb').getByRole('button', { name: 'Hoy' }).click();
  }
  await page.getByRole('button', { name: 'Ajustes' }).first().click();
}

async function exportBackup(page: Page): Promise<string> {
  await openSettings(page);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: /Exportar mis datos/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^timebly-\d{4}-\d{2}-\d{2}\.json$/);
  const file = await download.path();
  const backup = JSON.parse(await readFile(file, 'utf8')) as { format: string; tasks: unknown[] };
  expect(backup.format).toBe('timebly-backup');
  expect(backup.tasks).toHaveLength(LIVE);
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click();
  return file;
}

async function importBackup(page: Page, file: string, mode: RegExp): Promise<void> {
  await openSettings(page);
  await page.getByRole('button', { name: /Importar datos/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Importar datos' });
  await sheet.getByLabel('Fichero de copia').setInputFiles(file);
  await expect(sheet).toContainText(`${LIVE} tareas · copia del`);
  await sheet.getByRole('button', { name: mode }).click();
}

test('a backup restores everything on an empty server and device', async ({ page, browser, request }) => {
  await seed(request, MOCK_DAY);
  await open(page);
  await expect(await dumpRow(page, 'Leer 20 páginas')).toBeVisible();
  const file = await exportBackup(page);

  // Everything is gone: empty server, and a device that never synced.
  await request.post('/__test/reset');
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, locale, timezoneId, baseURL } =
    test.info().project.use;
  const ctx = await browser.newContext({
    viewport,
    userAgent,
    deviceScaleFactor,
    isMobile,
    hasTouch,
    locale,
    timezoneId,
    baseURL,
  });
  const fresh = await ctx.newPage();
  await open(fresh);
  await expect(await dumpRow(fresh, 'Leer 20 páginas')).toHaveCount(0);

  await importBackup(fresh, file, /Fusionar/);
  const sheet = fresh.getByRole('dialog', { name: 'Importar datos' });
  await expect(sheet.getByRole('status')).toHaveText(
    `Importación completada: ${LIVE} añadidas · 0 actualizadas · 0 omitidas.`,
  );
  await sheet.getByRole('button', { name: 'Listo' }).click();
  await expect(await dumpRow(fresh, 'Leer 20 páginas')).toBeVisible();
  await expect(await dumpRow(fresh, 'Comprar el regalo de Lucía')).toBeVisible();
  await ctx.close();
});

test('skip keeps what changed after the backup and rejects a wrong file', async ({ page, request }) => {
  const ids = await seed(request, MOCK_DAY);
  await open(page);
  await expect(await dumpRow(page, 'Leer 20 páginas')).toBeVisible();
  const file = await exportBackup(page);

  // After the backup: a rename (newer than the file) arrives from another device.
  const hlc = new Hlc('other', () => NOW.getTime());
  await request.post('/api/sync/push', {
    data: {
      clientId: 'other',
      ops: [
        {
          opId: randomUUID(),
          hlc: hlc.tick(),
          entity: 'task',
          id: ids['Leer 20 páginas'],
          fields: { title: 'Leer 30 páginas' },
        },
      ],
    },
  });
  await page.reload();
  await expect(await dumpRow(page, 'Leer 30 páginas')).toBeVisible();

  // A CSV is refused before anything is sent.
  await openSettings(page);
  await page.getByRole('button', { name: /Importar datos/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Importar datos' });
  await sheet.getByLabel('Fichero de copia').setInputFiles({
    name: 'timebly.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('date,title\r\n2026-12-01,Leer\r\n'),
  });
  await expect(sheet.getByRole('alert')).toContainText('no es un JSON');
  await sheet.getByRole('button', { name: 'Cerrar' }).click();

  await importBackup(page, file, /Omitir las que ya existen/);
  await expect(sheet.getByRole('status')).toHaveText(
    `Importación completada: 0 añadidas · 0 actualizadas · ${LIVE} omitidas.`,
  );
  await sheet.getByRole('button', { name: 'Listo' }).click();
  await expect(await dumpRow(page, 'Leer 30 páginas')).toBeVisible();
});
