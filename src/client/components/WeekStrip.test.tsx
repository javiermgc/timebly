// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('WeekStrip "back to today" button', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is hidden while today is on screen', () => {
    render(<WeekStrip selected="2026-12-15" today="2026-12-14" onSelect={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /^Volver a hoy/ })).toBeNull();
  });

  it('points towards today when it is outside the strip range and selects it on click', () => {
    const onSelect = vi.fn();
    const { container, rerender } = render(
      <WeekStrip selected="2027-03-10" today="2026-12-01" onSelect={onSelect} />,
    );
    const back = screen.getByRole('button', { name: 'Volver a hoy, Martes 1' });
    expect(back).toHaveClass('left');
    expect(back).toHaveTextContent('Hoy');
    fireEvent.click(back);
    expect(onSelect).toHaveBeenCalledWith('2026-12-01');

    rerender(<WeekStrip selected="2026-08-10" today="2026-12-01" onSelect={onSelect} />);
    expect(container.querySelector('.tback')).toHaveClass('right');
  });

  it('follows the scroll position when today is in range but scrolled out of view', () => {
    // Lay the pills out 52 px apart in a 300 px wide viewport.
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('pill') ? [...this.parentElement!.children].indexOf(this) * 52 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(46);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const { container } = render(<WeekStrip selected="2026-12-15" today="2026-12-01" onSelect={vi.fn()} />);
    const strip = container.querySelector<HTMLElement>('.week')!;
    // Today (1 Dec) is pill 30 → x = 1560; scrolled to show it, then past it and before it.
    strip.scrollLeft = 1500;
    fireEvent.scroll(strip);
    expect(container.querySelector('.tback')).toBeNull();
    strip.scrollLeft = 2000;
    fireEvent.scroll(strip);
    expect(container.querySelector('.tback')).toHaveClass('left');
    strip.scrollLeft = 900;
    fireEvent.scroll(strip);
    expect(container.querySelector('.tback')).toHaveClass('right');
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
