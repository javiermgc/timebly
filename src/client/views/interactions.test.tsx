// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.tsx';
import { app, db, engine } from '../lib/app.ts';
import { useClock } from '../lib/clock.ts';
import { dnd } from '../lib/dnd.ts';
import { useToast } from '../lib/toast.ts';
import { useUi } from '../lib/ui-store.ts';
import { installDom } from '../test/dom.ts';

const TODAY = '2026-12-04';
const task = async (id: string) => (await db.tasks.get(id))!;
const ptr = (type: string, y: number, target: EventTarget = window, init: PointerEventInit = {}) =>
  act(() => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientY: y, pointerId: 1, ...init }));
  });

beforeAll(() => engine.init());
beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.outbox.clear(), db.settings.clear()]);
  useClock.setState({ today: TODAY, nowMin: 9 * 60 + 30 });
  useUi.setState({ selected: TODAY, sheet: null, tab: 'hoy', timelineView: 'extended' });
  useToast.setState({ toast: null });
  dnd.taskId = null;
});
afterEach(() => vi.unstubAllGlobals());

async function seed() {
  const a = (await app.addTask(TODAY, 'Informe'))!;
  const b = (await app.addTask(TODAY, 'Gimnasio'))!;
  const c = (await app.addTask(TODAY, 'Correo'))!;
  await app.update(a, { startMin: 9 * 60, lengthMin: 60 });
  await app.update(b, { startMin: 11 * 60, lengthMin: 60 });
  await app.toggleTop(a);
  return { a, b, c };
}

describe('desktop', () => {
  beforeEach(() => installDom({ desktop: true }));
  const gridBox = async (title: string) =>
    (await screen.findAllByRole('button', { name: title }))
      .map((el) => el.closest<HTMLElement>('.gb'))
      .find(Boolean)!;

  it('moves a grid box by dragging, and reverts onto another box', async () => {
    const { a } = await seed();
    render(<App />);
    // Wait until the replica is fully loaded (the Top marker comes from the last write) so the box is stable.
    await screen.findByText(/★ Top/);
    await gridBox('Gimnasio');
    const box = await gridBox('Informe');
    box.setPointerCapture = vi.fn();
    Object.defineProperty(box, 'offsetTop', { value: 482, configurable: true }); // 09:00 at 30 min per 60 px from 05:00
    Object.defineProperty(box, 'offsetHeight', { value: 116, configurable: true });
    ptr('pointerdown', 100, box.querySelector('b')!);
    ptr('pointermove', 160);
    ptr('pointerup', 160);
    await waitFor(async () => expect((await task(a)).startMin).toBe(9 * 60 + 30));

    const moved = await gridBox('Informe');
    moved.setPointerCapture = vi.fn();
    Object.defineProperty(moved, 'offsetTop', { value: 542, configurable: true });
    Object.defineProperty(moved, 'offsetHeight', { value: 116, configurable: true });
    ptr('pointerdown', 100, moved.querySelector('b')!);
    ptr('pointermove', 220); // 10:30–11:30, onto Gimnasio at 11:00
    ptr('pointerup', 220);
    await waitFor(() => expect(useToast.getState().toast?.message).toMatch(/La caja vuelve a su sitio/));
    expect((await task(a)).startMin).toBe(9 * 60 + 30);
  });

  it('keeps the dragged box above the rest, with the look it had when picked up', async () => {
    await seed();
    render(<App />);
    await screen.findByText(/★ Top/);
    const box = await gridBox('Informe'); // 09:00–10:00, live at 09:30 and fused with the now marker
    const grid = document.querySelector<HTMLElement>('.tg')!;
    expect(box).toHaveClass('live');
    expect(grid.style.getPropertyValue('--ce')).toBe('1.000');
    box.setPointerCapture = vi.fn();
    Object.defineProperty(box, 'offsetTop', { value: 482, configurable: true });
    Object.defineProperty(box, 'offsetHeight', { value: 116, configurable: true });
    ptr('pointerdown', 200, box.querySelector('b')!);
    ptr('pointermove', 140); // 08:30–09:30: already over at 09:30, but it is still the box in your hand
    await waitFor(() => expect(box.querySelector('small')).toHaveTextContent('08:30–09:30'));
    expect(box).toHaveAttribute('data-dragging');
    expect(box).toHaveClass('live');
    expect(box).not.toHaveClass('past');
    expect(grid.style.getPropertyValue('--ce')).not.toBe('1.000'); // the marker lets go of it
    ptr('pointerup', 140);
    expect(box).not.toHaveAttribute('data-dragging');
    await waitFor(() => expect(box).toHaveClass('past'), { timeout: 3000 }); // after the commit lands
    expect(box).not.toHaveClass('live');
  });

  it('drops a brain dump task onto the grid', async () => {
    const { c } = await seed();
    render(<App />);
    const row = (await screen.findAllByText('Correo'))[0]!.closest('li')!;
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };
    fireEvent.dragStart(row, { dataTransfer });
    expect(dnd.taskId).toBe(c);
    const grid = document.querySelector<HTMLElement>('.tg')!;
    const at = (ev: Event) => {
      Object.defineProperty(ev, 'clientY', { value: 240 });
      fireEvent(grid, ev);
    };
    at(createEvent.dragOver(grid));
    fireEvent.dragLeave(grid, { relatedTarget: null });
    at(createEvent.dragOver(grid));
    at(createEvent.drop(grid));
    await waitFor(async () => expect((await task(c)).startMin).toBe(7 * 60));
    fireEvent.dragEnd(row);
    expect(dnd.taskId).toBeNull();
  });

  it('marks a box done, opens a slot and renames inline in the brain dump', async () => {
    const user = userEvent.setup();
    const { a, c } = await seed();
    render(<App />);
    const box = await gridBox('Informe');
    await user.click(within(box).getByRole('button', { name: 'Marcar hecha' }));
    await waitFor(async () => expect((await task(a)).done).toBe(true));
    await user.click(screen.getByRole('button', { name: 'Hueco 07:00' }));
    expect(useUi.getState().sheet).toEqual({ kind: 'slot', startMin: 420 });
    act(() => useUi.getState().closeSheet());

    const title = (await screen.findAllByText('Correo')).find((el) => el.classList.contains('tt'))!;
    await user.dblClick(title);
    title.textContent = 'Correo urgente';
    fireEvent.keyDown(title, { key: 'Enter' });
    await waitFor(async () => expect((await task(c)).title).toBe('Correo urgente'));
    await user.dblClick(title);
    title.textContent = 'descartado';
    fireEvent.keyDown(title, { key: 'Escape' });
    expect(title.textContent).toBe('Correo urgente');
  });

  it('offers no slot under a box, the time gutter included', async () => {
    const user = userEvent.setup();
    await seed(); // Informe 09:00–10:00
    render(<App />);
    await gridBox('Informe');
    for (const t of ['09:00', '09:15', '09:30', '09:45']) {
      expect(screen.queryByRole('button', { name: `Hueco ${t}` })).toBeNull();
    }
    expect(screen.getByRole('button', { name: 'Hueco 08:45' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hueco 10:00' })).toBeInTheDocument();
    const under = document.querySelectorAll<HTMLElement>('.tg .sl.occ');
    expect(under).toHaveLength(8); // Informe and Gimnasio, four slots each
    await user.click(under[0]!);
    expect(useUi.getState().sheet).toBeNull();
  });

  it('navigates days from the header, the week strip and the month picker', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole('button', { name: 'Semana siguiente' }));
    expect(useUi.getState().selected).toBe('2026-12-11');
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    await user.click(screen.getByRole('button', { name: 'Semana anterior' }));
    expect(useUi.getState().selected).toBe('2026-11-27');
    await user.click(screen.getByRole('button', { name: 'Hoy' }));
    expect(useUi.getState().selected).toBe(TODAY);
    const week = document.querySelector<HTMLElement>('.week')!;
    await user.click(within(week).getAllByRole('button')[0]!);
    expect(useUi.getState().selected).not.toBe(TODAY);
    fireEvent.wheel(week, { deltaY: 40, deltaX: 0 });
    fireEvent.pointerDown(week, { pointerType: 'mouse', button: 0, clientX: 200 });
    fireEvent.pointerMove(week, { clientX: 150 });
    expect(week).toHaveClass('wdrag');
    fireEvent.pointerUp(week);
    fireEvent.pointerDown(week, { pointerType: 'mouse', button: 0, clientX: 200 });
    fireEvent.pointerMove(week, { clientX: 100 });
    fireEvent.pointerLeave(week);
    expect(week).not.toHaveClass('wdrag');
    await user.click(screen.getByRole('button', { name: /diciembre|noviembre/i, expanded: false }));
    expect(screen.getByRole('button', { expanded: true })).toBeInTheDocument();
  });
});

describe('mobile', () => {
  beforeEach(() => installDom({ desktop: false }));

  it('opens the edit sheet from the timeline and fills a gap', async () => {
    const user = userEvent.setup();
    const { a } = await seed();
    render(<App />);
    const tl = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('.tl');
      expect(el?.querySelector('.row')).not.toBeNull();
      return el!;
    });
    await user.click(within(tl).getByRole('button', { name: 'Informe' }));
    expect(useUi.getState().sheet).toEqual({ kind: 'edit', id: a });
    act(() => useUi.getState().closeSheet());
    await user.click(tl.querySelector<HTMLElement>('.gap')!);
    expect(useUi.getState().sheet?.kind).toBe('slot');
    act(() => useUi.getState().closeSheet());
    const row = within(tl).getByRole('button', { name: 'Informe' }).closest('.row')!;
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Marcar hecha' }));
    await waitFor(async () => expect((await task(a)).done).toBe(true));
  });

  it('works the brain dump rows: tap, star, tomorrow and delete', async () => {
    const user = userEvent.setup();
    const { b, c } = await seed();
    act(() => useUi.getState().setTab('plan'));
    render(<App />);
    const row = async (title: string) =>
      (await screen.findAllByText(title)).map((el) => el.closest<HTMLElement>('li.dw')).find(Boolean)!;
    await user.click((await row('Correo')).querySelector('.tt')!);
    expect(useUi.getState().sheet).toEqual({ kind: 'edit', id: c });
    act(() => useUi.getState().closeSheet());
    await user.click(within(await row('Correo')).getByRole('button', { name: 'Prioridad' }));
    await waitFor(async () => expect((await task(c)).top).toBe(true));
    await user.click(within(await row('Correo')).getByRole('button', { name: 'Editar' }));
    act(() => useUi.getState().closeSheet());
    await user.click(within(await row('Correo')).getByRole('button', { name: 'Dar caja' }));
    expect(useUi.getState().sheet).toEqual({ kind: 'box', id: c });
    act(() => useUi.getState().closeSheet());
    await user.click(within(await row('Correo')).getByRole('button', { name: 'Mañana' }));
    await waitFor(async () => expect((await task(c)).date).toBe('2026-12-05'));
    await user.click(within(await row('Gimnasio')).getByRole('button', { name: 'Eliminar' }));
    await waitFor(async () => expect((await task(b)).dropped).toBe(true));
  });

  it('switches days from the date dropdown and the month picker', async () => {
    const user = userEvent.setup();
    act(() => useUi.getState().setTab('review'));
    render(<App />);
    await user.click(await screen.findByRole('button', { expanded: false }));
    const week = document.querySelector<HTMLElement>('.week')!;
    await user.click(within(week).getAllByRole('button')[0]!);
    expect(useUi.getState().selected).not.toBe(TODAY);
    act(() => {
      useUi.getState().selectDay(TODAY);
      useUi.getState().setTab('hoy');
    });
    await user.click(await screen.findByRole('button', { name: /diciembre/i, expanded: false }));
    const picker = document.querySelector<HTMLElement>('.mp, .mpk, [class*="mp"]:not(.mpb)');
    expect(picker).not.toBeNull();
  });
});
