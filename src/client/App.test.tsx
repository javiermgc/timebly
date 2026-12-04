// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { App } from './App.tsx';
import { app, db, engine } from './lib/app.ts';
import { useClock } from './lib/clock.ts';
import { useUi } from './lib/ui-store.ts';
import { installDom } from './test/dom.ts';

const TODAY = '2026-12-04';

async function seed() {
  const a = (await app.addTask(TODAY, 'Escribir informe'))!;
  const b = (await app.addTask(TODAY, 'Gimnasio'))!;
  await app.addTask(TODAY, 'Llamar a mamá');
  await app.update(a, { startMin: 9 * 60, lengthMin: 60 });
  await app.update(b, { startMin: 18 * 60, lengthMin: 45 });
  await app.toggleTop(a);
  return { a, b };
}

beforeAll(async () => {
  await engine.init();
});

beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.outbox.clear(), db.settings.clear()]);
  useClock.setState({ today: TODAY, nowMin: 9 * 60 + 30 });
  useUi.setState({ selected: TODAY, sheet: null, tab: 'hoy', timelineView: 'extended' });
});

describe('App on desktop', () => {
  beforeEach(() => installDom({ desktop: true }));

  it('shows the three columns with the day plan', async () => {
    await seed();
    render(<App />);
    expect(await screen.findAllByText('Escribir informe')).not.toHaveLength(0);
    expect(screen.getByText('Cajas de tiempo')).toBeInTheDocument();
    expect(document.body).toHaveClass('is-desk');
  });

  it('opens the edit sheet from a box title and renames the task', async () => {
    const user = userEvent.setup();
    await seed();
    render(<App />);
    const grid = (await screen.findByText('Cajas de tiempo')).closest('.card') as HTMLElement;
    await user.click(await within(grid).findByRole('button', { name: 'Escribir informe' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText(/Nombre/i);
    await user.clear(input);
    await user.type(input, 'Informe final{Enter}');
    await waitFor(async () =>
      expect((await db.tasks.toArray()).map((t) => t.title)).toContain('Informe final'),
    );
  });

  it('adds a task from the brain dump and changes day with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<App />);
    const input = await screen.findByPlaceholderText(/./);
    await user.type(input, 'Nueva tarea{Enter}');
    expect(await screen.findAllByText('Nueva tarea')).not.toHaveLength(0);
    await user.click(document.body);
    await user.keyboard('{ArrowRight}');
    expect(useUi.getState().selected).toBe('2026-12-05');
    await user.keyboard('{ArrowLeft}');
    expect(useUi.getState().selected).toBe(TODAY);
  });
});

describe('App on mobile', () => {
  beforeEach(() => installDom({ desktop: false }));

  it('renders today, the brain dump and the review tabs', async () => {
    const user = userEvent.setup();
    await seed();
    render(<App />);
    expect(await screen.findAllByText('Escribir informe')).not.toHaveLength(0);
    expect(document.body).toHaveClass('is-mobile');
    await user.click(screen.getByRole('button', { name: 'Compacta' }));
    expect(useUi.getState().timelineView).toBe('compact');
    act(() => useUi.getState().setTab('plan'));
    expect(await screen.findByText('Todas las tareas')).toBeInTheDocument();
    act(() => useUi.getState().setTab('review'));
    expect(await screen.findByText('Review del día')).toBeInTheDocument();
  });

  it('invites to fill an empty day', async () => {
    render(<App />);
    expect(await screen.findByText('Plan del día')).toBeInTheDocument();
  });
});
