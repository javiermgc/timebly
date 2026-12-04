// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WeekStrip } from './WeekStrip.tsx';
import { MonthPicker } from './MonthPicker.tsx';

describe('WeekStrip', () => {
  it('renders the previous, current and next month with state classes', () => {
    const { container } = render(<WeekStrip selected="2026-12-15" today="2026-12-01" onSelect={vi.fn()} />);
    const pills = container.querySelectorAll('.pill');
    expect(pills).toHaveLength(30 + 31 + 31);
    expect(pills[0]).toHaveAccessibleName('Domingo 1');
    expect(screen.getByRole('button', { name: 'Martes 15' })).toHaveClass('on');
    expect(screen.getByRole('button', { name: 'Martes 1' })).toHaveClass('tdy');
    expect(screen.getByRole('button', { name: 'Lunes 30' })).toHaveClass('past');
  });

  it('selects a day on click', () => {
    const onSelect = vi.fn();
    render(<WeekStrip selected="2026-12-15" today="2026-12-01" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole('button', { name: 'Miércoles 16' }));
    expect(onSelect).toHaveBeenCalledWith('2026-12-16');
  });
});

describe('MonthPicker', () => {
  it('lays out a Monday-first month and limits the years', () => {
    const { container } = render(<MonthPicker selected="2026-12-15" today="2026-12-01" onSelect={vi.fn()} />);
    expect(container.querySelectorAll('.dgr > i')).toHaveLength(1); // 1 Dec 2026 is a Tuesday
    expect(container.querySelectorAll('.dgr > button')).toHaveLength(31);
    fireEvent.click(screen.getByRole('button', { name: 'Año siguiente' }));
    expect(screen.getByRole('button', { name: 'Año siguiente' })).toBeDisabled();
  });
});
