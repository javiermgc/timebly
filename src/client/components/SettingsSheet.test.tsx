// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../shared/types.ts';
import { SettingsBody } from './SettingsSheet.tsx';

describe('SettingsBody', () => {
  it('keeps a six-hour day when stepping the range', () => {
    const onChange = vi.fn();
    const s = { ...DEFAULT_SETTINGS, dayStartHour: 18, dayEndHour: 24 };
    render(<SettingsBody settings={s} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Empieza el día: más' }));
    fireEvent.click(screen.getByRole('button', { name: 'Termina el día: más' }));
    fireEvent.click(screen.getByRole('button', { name: 'Termina el día: menos' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Empieza el día: menos' }));
    expect(onChange).toHaveBeenCalledWith({ dayStartHour: 17 });
  });

  it('switches the theme on the body right away', () => {
    const onChange = vi.fn();
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Claro' }));
    expect(document.body).toHaveClass('lt');
    expect(onChange).toHaveBeenCalledWith({ theme: 'light' });
  });

  it('offers the CSV export and hides notification rows', () => {
    render(<SettingsBody settings={DEFAULT_SETTINGS} onChange={vi.fn()} />);
    expect(screen.getByRole('link', { name: /Exportar mis datos/ })).toHaveAttribute('href', '/api/export.csv');
    expect(screen.queryByText(/Recordatorio de la review|Aviso al empezar/)).toBeNull();
  });
});
