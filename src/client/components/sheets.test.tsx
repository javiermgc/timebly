// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App.tsx';
import { app, db, engine } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { useToast } from '../lib/toast.ts';
import { useUi, type SheetState } from '../lib/ui-store.ts';
import { installDom } from '../test/dom.ts';

const TODAY = '2026-12-04';
const YESTERDAY = '2026-12-03';
const task = async (id: string) => (await db.tasks.get(id))!;
const open = (s: SheetState) => {
  act(() => useUi.getState().openSheet(s));
};
const sheet = () => screen.findByRole('dialog');

beforeAll(() => engine.init());
beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.outbox.clear(), db.settings.clear()]);
  useClock.setState({ today: TODAY, nowMin: 8 * 60 });
  useUi.setState({ selected: TODAY, sheet: null, tab: 'hoy', timelineView: 'extended' });
  useToast.setState({ toast: null });
  installDom({ desktop: true });
});

describe('edit sheet', () => {
  it('changes duration, box and day, and deletes', async () => {
    const user = userEvent.setup();
    const id = (await app.addTask(TODAY, 'Leer'))!;
    await app.update(id, { startMin: 600, lengthMin: 30 });
    render(<App />);
    open({ kind: 'edit', id });
    const d = await sheet();
    await user.click(within(d).getByRole('button', { name: '1 h' }));
    await waitFor(async () => expect((await task(id)).lengthMin).toBe(60));
    await user.click(within(d).getByRole('button', { name: 'Quitar caja' }));
    await waitFor(async () => expect((await task(id)).startMin).toBeNull());
    await user.click(await within(d).findByRole('button', { name: 'Dar caja' }));
    expect(useUi.getState().sheet).toEqual({ kind: 'box', id });

    open({ kind: 'edit', id });
    await user.click(within(await sheet()).getByRole('button', { name: 'Mover a mañana' }));
    await waitFor(async () => expect((await task(id)).date).toBe('2026-12-05'));

    open({ kind: 'edit', id });
    await user.click(within(await sheet()).getByRole('button', { name: 'Eliminar' }));
    await waitFor(async () => expect((await task(id)).dropped).toBe(true));
  });

  it('saves the name with Guardar and closes with Cancelar', async () => {
    const user = userEvent.setup();
    const id = (await app.addTask(TODAY, 'Leer'))!;
    render(<App />);
    open({ kind: 'edit', id });
    const input = within(await sheet()).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'Leer un libro');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(async () => expect((await task(id)).title).toBe('Leer un libro'));
    expect(useUi.getState().sheet).toBeNull();
    open({ kind: 'edit', id });
    await user.click(within(await sheet()).getByRole('button', { name: 'Cancelar' }));
    expect(useUi.getState().sheet).toBeNull();
  });
});

describe('slot sheet', () => {
  it('fills a free slot with a brain dump task', async () => {
    const user = userEvent.setup();
    const id = (await app.addTask(TODAY, 'Correr'))!;
    render(<App />);
    open({ kind: 'slot', startMin: 7 * 60 });
    const d = await sheet();
    expect(within(d).getByText('¿Qué va a las 07:00?')).toBeInTheDocument();
    await user.click(await within(d).findByRole('button', { name: /Correr/ }));
    await waitFor(async () => expect((await task(id)).startMin).toBe(7 * 60));
    expect(useToast.getState().toast?.message).toMatch(/tiene caja a las 07:00/);
  });

  it('says when the brain dump is empty', async () => {
    const user = userEvent.setup();
    render(<App />);
    open({ kind: 'slot', startMin: 7 * 60 });
    expect(await screen.findByText('El brain dump está vacío.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(useUi.getState().sheet).toBeNull();
  });

  it('refuses a slot inside an existing box', async () => {
    const user = userEvent.setup();
    const box = (await app.addTask(TODAY, 'Reunión'))!;
    await app.update(box, { startMin: 9 * 60, lengthMin: 60 });
    const id = (await app.addTask(TODAY, 'Correr'))!;
    render(<App />);
    open({ kind: 'slot', startMin: 9 * 60 + 15 });
    const d = await sheet();
    expect(await within(d).findByText('Hueco ocupado')).toBeInTheDocument();
    expect(within(d).getByText('A esa hora ya está «Reunión» (09:00–10:00).')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: /Correr/ })).toBeNull();
    await user.click(within(d).getByRole('button', { name: 'Cerrar' }));
    expect(useUi.getState().sheet).toBeNull();
    expect((await task(id)).startMin).toBeNull();
  });
});

describe('pending review', () => {
  it('shows the banner and resolves yesterday task by task', async () => {
    const user = userEvent.setup();
    const a = (await app.addTask(YESTERDAY, 'Correo'))!;
    const b = (await app.addTask(YESTERDAY, 'Compra'))!;
    const c = (await app.addTask(YESTERDAY, 'Banco'))!;
    await app.update(c, { startMin: 600 });
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /quedó sin review/ }));
    const d = await sheet();
    expect(within(d).getByText('Review de ayer')).toBeInTheDocument();
    const row = (title: string) => within(d).getByText(title).closest('li')!;
    await user.click(within(row('Correo')).getByRole('button', { name: 'Marcar hecha' }));
    await waitFor(async () => expect((await task(a)).done).toBe(true));
    await user.click(within(row('Compra')).getByRole('button', { name: /Hoy/ }));
    await waitFor(async () => expect((await task(b)).date).toBe(TODAY));
    await user.click(within(row('Banco')).getByRole('button', { name: 'Descartar' }));
    await waitFor(async () => expect((await task(c)).dropped).toBe(true));
    expect(await within(d).findByText('Todo al día')).toBeInTheDocument();
    await user.click(within(d).getByRole('button', { name: 'Cerrar' }));
    expect(useUi.getState().sheet).toBeNull();
  });

  it('moves everything left to today at once', async () => {
    const user = userEvent.setup();
    const a = (await app.addTask(YESTERDAY, 'Correo'))!;
    await app.addTask(YESTERDAY, 'Compra');
    render(<App />);
    open({ kind: 'pending' });
    await user.click(await within(await sheet()).findByRole('button', { name: 'Pasar las 2 a hoy' }));
    await waitFor(async () => expect((await task(a)).date).toBe(TODAY));
  });
});

describe('box sheet', () => {
  it('offers free slots, custom durations and a typed time, and validates it', async () => {
    const user = userEvent.setup();
    const busy = (await app.addTask(TODAY, 'Reunión'))!;
    await app.update(busy, { startMin: 600, lengthMin: 60 });
    const id = (await app.addTask(TODAY, 'Escribir'))!;
    render(<App />);
    open({ kind: 'box', id });
    const d = await sheet();
    await user.click(within(d).getByRole('button', { name: '30 min' }));
    await user.click(within(d).getByRole('button', { name: 'Otra' }));
    const minutes = within(d).getByLabelText('Duración en minutos');
    await user.clear(minutes);
    await user.type(minutes, '47');
    const time = within(d).getByLabelText('Hora de inicio');
    await user.clear(time);
    await user.type(time, '10:15');
    await user.click(within(d).getByRole('button', { name: /^Asignar/ }));
    expect(useToast.getState().toast?.message).toMatch(/Se solapa con «Reunión»/);
    await user.clear(time);
    await user.type(time, '03:00');
    await user.click(within(d).getByRole('button', { name: /^Asignar/ }));
    expect(useToast.getState().toast?.message).toMatch(/Elige una hora entre/);
    await user.clear(time);
    await user.type(time, '12:00');
    await user.click(within(d).getByRole('button', { name: /^Asignar/ }));
    await waitFor(async () => expect(await task(id)).toMatchObject({ startMin: 720, lengthMin: 45 }));
  });

  it('places a box on the first free slot', async () => {
    const user = userEvent.setup();
    const id = (await app.addTask(TODAY, 'Escribir'))!;
    render(<App />);
    open({ kind: 'box', id });
    const d = await sheet();
    await user.click(within(d).getByRole('button', { name: '08:00–09:00' }));
    await waitFor(async () => expect((await task(id)).startMin).toBe(480));
    expect(useUi.getState().sheet).toBeNull();
  });
});

describe('settings sheet', () => {
  it('opens from the header and saves a change', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: /Ajustes/ }));
    const d = await sheet();
    await user.click(within(d).getByRole('button', { name: 'Claro' }));
    await waitFor(async () => expect((await db.getSettings()).values.theme).toBe('light'));
  });

  it('keeps the header out of the scrolling area', async () => {
    render(<App />);
    open({ kind: 'settings' });
    const d = await sheet();
    const scroller = d.querySelector('.shsc')!;
    expect(scroller).toBeInTheDocument();
    expect(scroller).not.toContainElement(within(d).getByRole('button', { name: 'Cerrar' }));
    expect(scroller).toContainElement(within(d).getByRole('link', { name: /Exportar mis datos/ }));
  });
});
