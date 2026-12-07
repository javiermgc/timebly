import { useState } from 'react';
import { endOfMonth, format, startOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { daysBetween, monthOffset, toDate, toIso, weekdayInitials } from '../../shared/time.ts';
import { useDays, useSettings } from '../lib/hooks.ts';

interface Props {
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}

const MONTHS = Array.from({ length: 12 }, (_, i) => {
  const s = format(new Date(2026, i, 1), 'LLL', { locale: es }).replace('.', '');
  return s.charAt(0).toUpperCase() + s.slice(1, 3);
});

/** Year ‹ › / month grid / day grid (weeks start on the weekStart setting) with dots on days that have tasks. */
export function MonthPicker({ selected, today, onSelect }: Props) {
  const sel = toDate(selected);
  const thisYear = toDate(today).getFullYear();
  const [y, setY] = useState(sel.getFullYear());
  const [m, setM] = useState(sel.getMonth());
  const first = new Date(y, m, 1);
  const from = toIso(startOfMonth(first));
  const to = toIso(endOfMonth(first));
  const days = useDays(from, to);
  const { weekStart } = useSettings();
  const offset = monthOffset(from, weekStart);
  const Y0 = thisYear - 1;
  const Y1 = thisYear + 1;
  const tx = toDate(today);

  return (
    <div className="mpp" role="dialog" aria-label="Elegir fecha">
      <div className="mph">
        <button
          type="button"
          className="mpa"
          aria-label="Año anterior"
          disabled={y <= Y0}
          onClick={() => setY(y - 1)}
        >
          ‹
        </button>
        <b className="mpyb">{y}</b>
        <button
          type="button"
          className="mpa"
          aria-label="Año siguiente"
          disabled={y >= Y1}
          onClick={() => setY(y + 1)}
        >
          ›
        </button>
      </div>
      <div className="mgrid">
        {MONTHS.map((name, i) => (
          <button
            key={name}
            type="button"
            className={[i === m && 'on', i === tx.getMonth() && y === tx.getFullYear() && 'now']
              .filter(Boolean)
              .join(' ')}
            onClick={() => setM(i)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="dgr">
        {weekdayInitials(weekStart).map((w, i) => (
          <span key={i}>{w}</span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <i key={`e${i}`} />
        ))}
        {daysBetween(from, to).map((d) => (
          <button
            key={d}
            type="button"
            className={[d === selected && 'on', d === today && 'now'].filter(Boolean).join(' ')}
            onClick={() => onSelect(d)}
          >
            {toDate(d).getDate()}
            {(days.get(d)?.count ?? 0) > 0 && <em />}
          </button>
        ))}
      </div>
      <div className="mpf">
        <button type="button" onClick={() => onSelect(today)}>
          Ir a hoy
        </button>
      </div>
    </div>
  );
}
