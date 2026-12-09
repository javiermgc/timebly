// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportResult } from '../../shared/backup.ts';
import { useUi } from '../lib/ui-store.ts';
import { installDom } from '../test/dom.ts';
import { ImportSheet } from './ImportSheet.tsx';

const BACKUP = {
  format: 'timebly-backup',
  version: 1,
  exportedAt: '2026-12-09T10:00:00.000Z',
  tasks: [{ dropped: false }, { dropped: false }, { dropped: true }],
  settings: { values: {}, clocks: {} },
};
const RESULT: ImportResult = { added: 1, updated: 1, skipped: 0, settings: 'updated', seq: 3, notices: [] };
const upload = (body: unknown, name = 'timebly.json') =>
  new File([typeof body === 'string' ? body : JSON.stringify(body)], name, { type: 'application/json' });

beforeEach(() => {
  installDom({ desktop: true });
  useUi.setState({ sheet: { kind: 'import' } });
});
afterEach(() => vi.unstubAllGlobals());

describe('ImportSheet', () => {
  it('asks for the mode before importing and shows the summary', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn(() => Promise.resolve(new Response(JSON.stringify(RESULT), { status: 200 })));
    vi.stubGlobal('fetch', fetch);
    const sync = vi.fn(async () => {});
    render(<ImportSheet sync={sync} />);
    await user.upload(screen.getByLabelText('Fichero de copia'), upload(BACKUP));
    expect(await screen.findByText(/2 tareas · copia del 9 de diciembre de 2026/)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Fusionar/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Importación completada: 1 añadida · 1 actualizada · 0 omitidas. Ajustes actualizados.',
    );
    expect(
      JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string),
    ).toMatchObject({
      mode: 'merge',
    });
    expect(sync).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Listo' }));
    expect(useUi.getState().sheet).toBeNull();
  });

  it('explains why a file is not accepted and applies nothing', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    render(<ImportSheet sync={async () => {}} />);
    await user.upload(screen.getByLabelText('Fichero de copia'), upload('date,title\n', 'timebly.csv'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no es un JSON/);
    await user.upload(screen.getByLabelText('Fichero de copia'), upload({ ...BACKUP, version: 7 }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/versión más nueva/));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps the file loaded when the server rejects it', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', () =>
      Promise.resolve(new Response(JSON.stringify({ error: 'invalid' }), { status: 400 })),
    );
    render(<ImportSheet sync={async () => {}} />);
    await user.upload(screen.getByLabelText('Fichero de copia'), upload(BACKUP));
    await user.click(await screen.findByRole('button', { name: /Omitir las que ya existen/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/dañada o incompleta/);
    expect(screen.getByRole('button', { name: /Fusionar/ })).toBeEnabled();
  });
});
