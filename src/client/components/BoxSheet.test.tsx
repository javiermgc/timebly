// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Task } from '../../shared/types.ts';
import { useToast } from '../lib/toast.ts';
import { BoxPicker } from './BoxSheet.tsx';

const task = (id: string, title: string, startMin: number | null, lengthMin = 60): Task => ({
  id,
  date: '2026-12-01',
  title,
  startMin,
  lengthMin,
  color: 'sky',
  done: false,
  top: false,
  carried: false,
  carriedFrom: null,
  createdAt: '2026-12-01T08:00:00.000Z',
});

const target = task('x', 'Leer 20 páginas', null, 30);
const tasks = [task('a', 'Revisión', 600), task('b', 'Blog', 660), task('c', 'Comer', 810), target];

describe('BoxPicker', () => {
  beforeEach(() => useToast.setState({ toast: null }));

  it('offers the next six free slots from now', () => {
    render(
      <BoxPicker task={target} tasks={tasks} settings={DEFAULT_SETTINGS} fromMin={620} onPlace={vi.fn()} />,
    );
    const labels = screen.getAllByRole('button', { name: /^\d\d:\d\d–/ }).map((b) => b.textContent);
    expect(labels).toEqual([
      '12:00–13:00',
      '12:30–13:30',
      '14:30–15:30',
      '15:00–16:00',
      '15:30–16:30',
      '16:00–17:00',
    ]);
  });

  it('places a slot with the chosen duration', () => {
    const onPlace = vi.fn();
    render(
      <BoxPicker task={target} tasks={tasks} settings={DEFAULT_SETTINGS} fromMin={620} onPlace={onPlace} />,
    );
    fireEvent.click(screen.getByRole('button', { name: '12:00–13:00' }));
    expect(onPlace).toHaveBeenCalledWith(720, 60);
  });

  it('offers a 15-minute chip first and quarter-hour slots for it', () => {
    const onPlace = vi.fn();
    render(
      <BoxPicker task={target} tasks={tasks} settings={DEFAULT_SETTINGS} fromMin={620} onPlace={onPlace} />,
    );
    const chips = screen.getAllByRole('button', { name: /^\d+ min$|^\d+(,\d+)? h$/ });
    expect(chips.map((b) => b.textContent)).toEqual(['15 min', '30 min', '1 h', '1,5 h', '2 h']);
    fireEvent.click(screen.getByRole('button', { name: '15 min' }));
    const labels = screen.getAllByRole('button', { name: /^\d\d:\d\d–/ }).map((b) => b.textContent);
    expect(labels.slice(0, 3)).toEqual(['12:00–12:15', '12:15–12:30', '12:30–12:45']);
    fireEvent.click(screen.getByRole('button', { name: '12:15–12:30' }));
    expect(onPlace).toHaveBeenCalledWith(735, 15);
  });

  it('accepts a custom duration rounded to 5 minutes', () => {
    render(<BoxPicker task={target} tasks={tasks} settings={DEFAULT_SETTINGS} onPlace={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Otra' }));
    fireEvent.change(screen.getByLabelText('Duración en minutos'), { target: { value: '26' } });
    expect(screen.getByRole('button', { name: 'Asignar 25 min' })).toBeInTheDocument();
  });

  it('rejects a custom time that overlaps or falls outside the day', () => {
    const onPlace = vi.fn();
    render(<BoxPicker task={target} tasks={tasks} settings={DEFAULT_SETTINGS} onPlace={onPlace} />);
    const time = screen.getByLabelText('Hora de inicio');
    fireEvent.change(time, { target: { value: '11:30' } });
    fireEvent.click(screen.getByRole('button', { name: /^Asignar/ }));
    expect(useToast.getState().toast?.message).toBe('Se solapa con «Blog» (11:00–12:00).');
    fireEvent.change(time, { target: { value: '04:00' } });
    fireEvent.click(screen.getByRole('button', { name: /^Asignar/ }));
    expect(useToast.getState().toast?.message).toBe('Elige una hora entre las 05:00 y las 24:00.');
    fireEvent.change(time, { target: { value: '18:00' } });
    fireEvent.click(screen.getByRole('button', { name: /^Asignar/ }));
    expect(onPlace).toHaveBeenCalledWith(1080, 60);
  });
});
