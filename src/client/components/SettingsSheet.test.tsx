// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/types.ts';
import { SettingsBody, type SettingsUpdate } from './SettingsSheet.tsx';

/** Applies every update the body emitted to `base`, in order, like the sheet's queue does. */
const applied = (fn: ReturnType<typeof vi.fn>, base: Settings) =>
  fn.mock.calls.reduce<Settings>((s, [u]) => ({ ...s, ...(u as SettingsUpdate)(s) }), base);

describe('SettingsBody', () => {
  it('keeps a six-hour day when stepping the range', () => {
    const onChange = vi.fn();
    const s = { ...DEFAULT_SETTINGS, dayStartHour: 18, dayEndHour: 24 };
    render(<SettingsBody settings={s} onChange={onChange} onNotify={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Empieza el día: más' }));
    fireEvent.click(screen.getByRole('button', { name: 'Termina el día: más' }));
    fireEvent.click(screen.getByRole('button', { name: 'Termina el día: menos' }));
    expect(applied(onChange, s)).toMatchObject({ dayStartHour: 18, dayEndHour: 24 });
    fireEvent.click(screen.getByRole('button', { name: 'Empieza el día: menos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Empieza el día: menos' }));
    expect(applied(onChange, s)).toMatchObject({ dayStartHour: 16, dayEndHour: 24 });
  });

  it('switches the theme on the body right away', () => {
    const onChange = vi.fn();
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={onChange} onNotify={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Claro' }));
    expect(document.body).toHaveClass('lt');
    expect(applied(onChange, DEFAULT_SETTINGS).theme).toBe('light');
  });

  it('picks the first day of the week and the time format', () => {
    const onChange = vi.fn();
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={onChange} onNotify={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Lunes' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Domingo' }));
    fireEvent.click(screen.getByRole('button', { name: /^12 h/ }));
    expect(applied(onChange, DEFAULT_SETTINGS)).toMatchObject({ weekStart: 0, timeFormat: '12h' });
  });

  it('shows hours in the chosen format', () => {
    render(
      <SettingsBody
        settings={{ ...DEFAULT_SETTINGS, timeFormat: '12h' }}
        onChange={vi.fn()}
        onNotify={vi.fn()}
      />,
    );
    expect(screen.getByText('Cada día a las 9:00 p. m.')).toBeInTheDocument();
  });

  it('offers the CSV export', () => {
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNotify={vi.fn()} />);
    expect(screen.getByRole('link', { name: /Exportar mis datos/ })).toHaveAttribute(
      'href',
      '/api/export.csv',
    );
  });

  it('routes notification toggles through onNotify and steps the reminder hour', () => {
    const onChange = vi.fn();
    const onNotify = vi.fn();
    render(
      <SettingsBody
        settings={{ ...DEFAULT_SETTINGS, reviewHour: 23 }}
        onChange={onChange}
        onNotify={onNotify}
      />,
    );
    fireEvent.click(screen.getByRole('switch', { name: /Aviso al empezar cada caja/ }));
    expect(onNotify).toHaveBeenCalledWith('notifyBoxStart', false);
    fireEvent.click(screen.getByRole('button', { name: 'Hora del recordatorio: más' }));
    expect(applied(onChange, { ...DEFAULT_SETTINGS, reviewHour: 23 }).reviewHour).toBe(23);
    fireEvent.click(screen.getByRole('button', { name: 'Hora del recordatorio: menos' }));
    expect(applied(onChange, { ...DEFAULT_SETTINGS, reviewHour: 23 }).reviewHour).toBe(22);
  });
});
