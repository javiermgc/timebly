import { useEffect, useRef, useState } from 'react';
import { app } from '../lib/app.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconPlus } from './icons.tsx';

export function AddTaskForm({ date }: { date: string }) {
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const focusAdd = useUi((s) => s.focusAdd);
  useEffect(() => {
    if (focusAdd) input.current?.focus({ preventScroll: false });
  }, [focusAdd]);
  return (
    <form
      className="add"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await app.addTask(date, value)) setValue('');
        input.current?.focus({ preventScroll: true });
      }}
    >
      <input
        ref={input}
        name="t"
        placeholder="Añadir al brain dump…"
        autoComplete="off"
        aria-label="Nueva tarea"
        maxLength={200}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button type="submit" aria-label="Añadir">
        <IconPlus />
      </button>
    </form>
  );
}
