// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Task } from '../../shared/types.ts';
import { ReviewBody } from './ReviewPanel.tsx';

const t = (id: string, done: boolean): Task => ({
  id,
  date: '2026-12-01',
  title: `Tarea ${id}`,
  startMin: null,
  lengthMin: 30,
  color: 'sage',
  done,
  top: false,
  carried: false,
  carriedFrom: null,
  createdAt: '2026-12-01T08:00:00.000Z',
});

describe('ReviewBody', () => {
  it('counts done tasks and offers to move the rest', () => {
    const { container } = render(
      <ReviewBody date="2026-12-01" tasks={[t('a', true), t('b', true), t('c', false)]} />,
    );
    expect(container.querySelector('.meter p')).toHaveTextContent('2 de 3 tareas hechas');
    expect(screen.getByRole('button', { name: 'Pasar 1 tarea al miércoles 2' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Descartar' })).toHaveLength(1);
  });

  it('shows the all-clear state when nothing is left', () => {
    render(<ReviewBody date="2026-12-01" tasks={[t('a', true)]} />);
    expect(screen.getByText('Día al día')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Pasar/ })).toBeNull();
  });
});
