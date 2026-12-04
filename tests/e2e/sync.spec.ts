import { expect, test, type Page } from '@playwright/test';
import { offline, online, tab, twoDevices } from './devices.ts';
import { MOCK_DAY, seed } from './helpers.ts';

// Two devices against one server: run once, not per project.
test.beforeEach(async ({ request }, info) => {
  test.skip(info.project.name !== 'desktop', 'runs its own phone and desktop contexts');
  await seed(request, MOCK_DAY);
});

const SYNC = { timeout: 2_000 };
const toast = (page: Page) => page.locator('#toast');

/** Waits until the server holds a change, so the other device's later push really arrives second. */
async function onServer(
  page: Page,
  title: string,
  check: (t: Record<string, unknown> | undefined) => boolean,
) {
  await expect
    .poll(async () => {
      const r = await (await page.request.get('/api/sync/pull?since=0')).json();
      return check(r.tasks.find((t: { title: string }) => t.title === title));
    })
    .toBe(true);
}

/** Opens a task's edit sheet from the brain dump (phone: tap the title; desk: pencil). */
async function editFromDump(page: Page, title: string, desk: boolean) {
  const row = page.locator('.dw', { hasText: title });
  if (desk) await row.getByRole('button', { name: 'Editar' }).click({ force: true });
  else await row.locator('.tt').click();
  return page.getByRole('dialog');
}

/** Gives a brain-dump task a box at `time` with `duration` (a chip label) through the box sheet. */
async function boxAt(page: Page, title: string, time: string, duration: string) {
  await page.locator('.dw', { hasText: title }).getByRole('button', { name: 'Dar caja' }).click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: duration, exact: true }).click();
  await sheet.getByLabel('Hora de inicio').fill(time);
  await sheet.getByRole('button', { name: /^Asignar/ }).click();
  await expect(sheet).toHaveCount(0);
}

test('live update reaches the other device without interaction', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  const sheet = await editFromDump(desk.page, 'Gimnasio', true);
  await sheet.getByRole('button', { name: 'Cambiar hora' }).click();
  await desk.page.getByRole('dialog').getByLabel('Hora de inicio').fill('20:00');
  await desk.page.getByRole('dialog').getByRole('button', { name: 'Asignar 1 h' }).click();
  await expect(desk.page.locator('.gb', { hasText: 'Gimnasio' }).locator('small')).toHaveText('20:00–21:00');
  await expect(phone.page.locator('.tl .row', { hasText: 'Gimnasio' }).locator('small')).toContainText(
    '20:00–21:00',
    SYNC,
  );
});

test('offline edits survive a reload and sync on reconnect', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  await offline(phone);
  await phone.page
    .locator('.tr', { hasText: 'Facturas de noviembre' })
    .getByRole('button', { name: 'Marcar hecha' })
    .click();
  await tab(phone.page, 'Brain dump');
  const input = phone.page.getByRole('textbox', { name: 'Nueva tarea' });
  await input.fill('Comprar pan');
  await input.press('Enter');
  await tab(phone.page, 'Hoy');
  await expect(phone.page.locator('.sync')).toHaveText('Sin conexión · 2 cambios pendientes');

  await phone.page.reload();
  await expect(phone.page.locator('.tr', { hasText: 'Facturas de noviembre' })).toHaveClass(/dn/);
  await expect(phone.page.locator('.sync')).toHaveText('Sin conexión · 2 cambios pendientes');
  await tab(phone.page, 'Brain dump');
  await expect(phone.page.locator('.dw', { hasText: 'Comprar pan' })).toBeVisible();

  await online(phone);
  await expect(desk.page.locator('.dw', { hasText: 'Comprar pan' })).toBeVisible(SYNC);
  await expect(desk.page.locator('.tr', { hasText: 'Facturas de noviembre' })).toHaveClass(/dn/, SYNC);
  await tab(phone.page, 'Hoy');
  await expect(phone.page.locator('.sync')).toHaveCount(0);
});

test('same field: the newer edit wins, other fields are kept', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  await offline(phone);
  await phone.page
    .locator('.tr', { hasText: 'Escribir el post del blog' })
    .getByRole('button', { name: 'Marcar hecha' })
    .click();
  await phone.page.locator('.tr .tt', { hasText: 'Escribir el post del blog' }).click();
  let sheet = phone.page.getByRole('dialog');
  await sheet.getByLabel('Nombre').fill('Móvil');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(phone.page.locator('.tr', { hasText: 'Móvil' })).toBeVisible();

  await phone.page.waitForTimeout(50);
  sheet = await editFromDump(desk.page, 'Escribir el post del blog', true);
  await sheet.getByLabel('Nombre').fill('Escritorio');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(desk.page.locator('.tr', { hasText: 'Escritorio' })).toBeVisible();
  await onServer(desk.page, 'Escritorio', (t) => !!t);

  await online(phone);
  await expect(phone.page.locator('.tr', { hasText: 'Escritorio' })).toBeVisible(SYNC);
  await expect(phone.page.locator('.tr', { hasText: 'Escritorio' })).toHaveClass(/dn/);
  await expect(desk.page.locator('.tr', { hasText: 'Escritorio' })).toHaveClass(/dn/, SYNC);
});

test('slot conflict: the box already on the server keeps its slot', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  await offline(phone);
  await tab(phone.page, 'Brain dump');
  await boxAt(phone.page, 'Leer 20 páginas', '16:30', '30 min');
  await boxAt(desk.page, 'Renovar el dominio web', '16:30', '30 min');
  await onServer(desk.page, 'Renovar el dominio web', (t) => t?.startMin === 990);

  await online(phone);
  await expect(toast(phone.page)).toHaveText(
    '«Leer 20 páginas» ha perdido su hueco, está en el brain dump',
    SYNC,
  );
  await expect(
    phone.page.locator('.dw', { hasText: 'Leer 20 páginas' }).getByRole('button', { name: 'Dar caja' }),
  ).toBeVisible();
  await expect(
    phone.page.locator('.dw', { hasText: 'Renovar el dominio web' }).locator('.chip'),
  ).toContainText('16:30', SYNC);
  await expect(desk.page.locator('.gb', { hasText: 'Renovar el dominio web' }).locator('small')).toHaveText(
    '16:30–17:00',
  );
  await expect(desk.page.locator('.gb', { hasText: 'Leer 20 páginas' })).toHaveCount(0);
});

test('delete wins over an offline edit, and can be recovered', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  await offline(phone);
  await tab(phone.page, 'Brain dump');
  const sheet = await editFromDump(desk.page, 'Ordenar el escritorio', true);
  await sheet.getByRole('button', { name: 'Eliminar' }).click();
  await expect(desk.page.locator('.dw', { hasText: 'Ordenar el escritorio' })).toHaveCount(0);
  await onServer(desk.page, 'Ordenar el escritorio', (t) => t?.dropped === true);

  const ps = await editFromDump(phone.page, 'Ordenar el escritorio', false);
  await ps.getByLabel('Nombre').fill('Ordenar la mesa');
  await ps.getByRole('button', { name: 'Guardar' }).click();

  await online(phone);
  await expect(toast(phone.page)).toContainText('se eliminó en otro dispositivo', SYNC);
  await expect(phone.page.locator('.dw', { hasText: 'Ordenar la' })).toHaveCount(0);
  await toast(phone.page).getByRole('button', { name: 'Recuperar' }).click();
  await expect(phone.page.locator('.dw', { hasText: 'Ordenar la mesa' })).toBeVisible();
  await expect(desk.page.locator('.dw', { hasText: 'Ordenar la mesa' })).toBeVisible(SYNC);
});

test('a box outside a range narrowed elsewhere goes back to the brain dump', async ({ browser }) => {
  const { phone, desk } = await twoDevices(browser);
  await offline(phone);
  await desk.page.getByRole('button', { name: 'Ajustes' }).click();
  const more = desk.page.getByRole('dialog').getByRole('button', { name: 'Empieza el día: más' });
  for (let i = 0; i < 3; i++) await more.click();
  await expect(desk.page.getByRole('dialog').locator('.stp output').first()).toHaveText('08:00');
  await expect
    .poll(
      async () =>
        (await (await desk.page.request.get('/api/sync/pull?since=0')).json()).settings?.values?.dayStartHour,
    )
    .toBe(8);

  await tab(phone.page, 'Brain dump');
  await boxAt(phone.page, 'Comprar el regalo de Lucía', '06:00', '30 min');
  await expect(
    phone.page.locator('.dw', { hasText: 'Comprar el regalo de Lucía' }).locator('.chip'),
  ).toContainText('06:00');

  await online(phone);
  await expect(toast(phone.page)).toHaveText(
    '«Comprar el regalo de Lucía» queda fuera del horario y vuelve al brain dump',
    SYNC,
  );
  await expect(
    phone.page
      .locator('.dw', { hasText: 'Comprar el regalo de Lucía' })
      .getByRole('button', { name: 'Dar caja' }),
  ).toBeVisible();
});
