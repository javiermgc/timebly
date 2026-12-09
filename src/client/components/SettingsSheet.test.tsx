// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/types.ts';
import { useFeedbackPrefs } from '../lib/feedback.ts';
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

  it('toggles sound and vibration on this device, both on by default', () => {
    const vibrate = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    const onChange = vi.fn();
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={onChange} onNotify={vi.fn()} />);
    const sound = screen.getByRole('switch', { name: /Sonidos/ });
    const vib = screen.getByRole('switch', { name: /Vibración/ });
    expect(sound).toHaveAttribute('aria-checked', 'true');
    expect(vib).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(sound);
    fireEvent.click(vib);
    expect(useFeedbackPrefs.getState()).toMatchObject({ sound: false, vibration: false });
    expect(screen.getByRole('switch', { name: /Sonidos/ })).toHaveAttribute('aria-checked', 'false');
    expect(onChange).not.toHaveBeenCalled();
    useFeedbackPrefs.getState().set({ sound: true, vibration: true });
    delete (navigator as { vibrate?: unknown }).vibrate;
  });

  it('hides the vibration switch where the browser cannot vibrate', () => {
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={vi.fn()} onNotify={vi.fn()} />);
    expect(screen.getByRole('switch', { name: /Sonidos/ })).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Vibración/ })).toBeNull();
  });
});
