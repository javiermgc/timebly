import { useEffect, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { carriedDays } from '../../shared/review.ts';
import type { Task } from '../../shared/types.ts';
import { app } from '../lib/app.ts';
import { dnd } from '../lib/dnd.ts';
import { S } from '../lib/strings.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconPencil } from './icons.tsx';
import { TimeChip } from './TimeChip.tsx';

const OPEN_X = -150;

/** Brain dump row: ★, title, time chip or "Dar caja"; swipe left on mobile, inline rename on desktop. */
export function DumpRow({ task: t, desktop }: { task: Task; desktop: boolean }) {
  const openSheet = useUi((s) => s.openSheet);
  const row = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLLIElement>(null);
  const title = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const swiped = useRef(false);

  const bind = useDrag(
    ({ movement: [mx], last, tap, event }) => {
      if (tap || desktop || editing) return;
      if ((event.target as HTMLElement).closest('button')) return;
      const el = row.current!;
      const x = Math.max(OPEN_X, Math.min(0, (open ? OPEN_X : 0) + mx));
      el.classList.add('drag');
      el.style.transform = `translateX(${x}px)`;
      if (last) {
        el.classList.remove('drag');
        const next = x < -60;
        el.style.transform = next ? `translateX(${OPEN_X}px)` : '';
        setOpen(next);
        swiped.current = true;
        setTimeout(() => (swiped.current = false), 50);
      }
    },
    { axis: 'x', filterTaps: true },
  );

  // Close an open row when tapping anywhere else.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('.sw') && wrap.current?.contains(e.target as Node)) return;
      setOpen(false);
      if (row.current) row.current.style.transform = '';
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  useEffect(() => {
    if (!editing || !title.current) return;
    title.current.focus();
    document.getSelection()?.selectAllChildren(title.current);
  }, [editing]);

  const finishRename = (save: boolean) => {
    const v = title.current?.textContent ?? '';
    setEditing(false);
    if (save) void app.rename(t.id, v);
    else if (title.current) title.current.textContent = t.title;
  };

  const draggable = desktop && t.startMin == null && !t.done;
  return (
    <li
      ref={wrap}
      className="dw"
      draggable={draggable || undefined}
      data-drag={draggable ? t.id : undefined}
      onDragStart={(e) => {
        if (!draggable) return;
        e.dataTransfer.setData('text/plain', t.id);
        e.dataTransfer.effectAllowed = 'move';
        dnd.taskId = t.id;
      }}
      onDragEnd={() => (dnd.taskId = null)}
    >
      <div
        ref={row}
        {...bind()}
        className={`dr${t.startMin != null ? ' bx' : ''}${t.done ? ' dn' : ''}${open ? ' open' : ''}`}
      >
        <button
          type="button"
          className={`st${t.top ? ' on' : ''}`}
          aria-label="Prioridad"
          aria-pressed={t.top}
          onClick={() => app.toggleTop(t.id)}
        >
          ★
        </button>
        {/* Clicking the title is a pointer shortcut for the "Editar" button next to it; when editing, the
            span is a contentEditable text field with its own keyboard handling. */}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <span
          ref={title}
          className="tt"
          contentEditable={editing || undefined}
          suppressContentEditableWarning
          onClick={() => {
            if (desktop || swiped.current) return;
            if (open) return;
            openSheet({ kind: 'edit', id: t.id });
          }}
          onDoubleClick={() => desktop && setEditing(true)}
          onBlur={() => editing && finishRename(true)}
          onKeyDown={(e) => {
            if (!editing) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              title.current?.blur();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              finishRename(false);
            }
          }}
        >
          {t.title}
          {t.carried && !editing && <em>↻ {S.carried(carriedDays(t) ?? 1)}</em>}
        </span>
        <button
          type="button"
          className="ed"
          aria-label="Editar"
          onClick={() => openSheet({ kind: 'edit', id: t.id })}
        >
          <IconPencil />
        </button>
        {t.startMin != null ? (
          <TimeChip task={t} />
        ) : (
          <button type="button" className="cj" onClick={() => openSheet({ kind: 'box', id: t.id })}>
            Dar caja
          </button>
        )}
      </div>
      <span className="sw">
        <button type="button" onClick={() => app.moveToTomorrow(t.id)}>
          Mañana
        </button>
        <button type="button" className="del" onClick={() => app.drop(t.id)}>
          Eliminar
        </button>
      </span>
    </li>
  );
}
