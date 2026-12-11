// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { app, db, engine } from '../lib/app.ts';
import { useUi } from '../lib/ui-store.ts';
import { installDom } from '../test/dom.ts';
import { CollapsibleTopThree } from './CollapsibleTopThree.tsx';

const DAY = '2026-12-04';

const addTop = async (title: string, patch: { startMin?: number; done?: boolean } = {}) => {
  const id = (await app.addTask(DAY, title))!;
  await app.update(id, {
    top: true,
    ...(patch.startMin != null ? { startMin: patch.startMin, lengthMin: 30 } : {}),
  });
  if (patch.done) await app.toggleDone(id);
  return id;
};

beforeAll(() => engine.init());
beforeEach(async () => {
  await Promise.all([db.tasks.clear(), db.outbox.clear()]);
  localStorage.clear();
  installDom({ desktop: false });
  useUi.setState({ selected: DAY, topCollapsed: false });
});

describe('CollapsibleTopThree', () => {
  it('collapses to a summary and expands again, remembering the state', async () => {
    const user = userEvent.setup();
    await addTop('Enviar presupuesto', { startMin: 540, done: true });
    await addTop('Preparar la demo', { startMin: 690 });
    await addTop('Llamar al gestor');
    render(<CollapsibleTopThree date={DAY} isToday />);

    const header = await screen.findByRole('button', { name: /Top 3 de hoy/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(header).toHaveTextContent('1/3'));
    expect(screen.getByText('Preparar la demo')).toBeVisible();

    await user.click(header);
    const summary = screen.getByRole('button', { expanded: false });
    expect(summary).toHaveTextContent('Top 3 · 1/3 hechas');
    expect(summary).toHaveTextContent('Siguiente: Preparar la demo · 11:30');
    expect(screen.queryByText('Llamar al gestor')).toBeNull();
    expect(localStorage.getItem('timebly.top3Collapsed')).toBe('1');

    summary.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: /Top 3 de hoy/ })).toHaveAttribute('aria-expanded', 'true');
    expect(useUi.getState().topCollapsed).toBe(false);
    expect(localStorage.getItem('timebly.top3Collapsed')).toBe('0');
  });

  it('summarises an empty and a finished Top 3', async () => {
    useUi.setState({ topCollapsed: true });
    const { rerender } = render(<CollapsibleTopThree date={DAY} isToday={false} />);
    expect(await screen.findByRole('button', { expanded: false })).toHaveTextContent(
      'Elige tus 3 prioridades',
    );

    await addTop('Leer', { done: true });
    rerender(<CollapsibleTopThree date={DAY} isToday={false} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { expanded: false })).toHaveTextContent(
        'Top 3 · 1/1 hechasTodo hecho',
      ),
    );
  });
});
