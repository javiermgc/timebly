import { useState } from 'react';
import { addDays, dayLabel, monthName, monthYear, relativeLabel } from '../../shared/time.ts';
import { useClock } from '../lib/clock.ts';
import { selectBoxes, useDayTasks } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';
import { IconChevronDown, IconChevronLeft, IconChevronRight, IconGear } from './icons.tsx';
import { MonthPicker } from './MonthPicker.tsx';
import { ProgressRing } from './ProgressRing.tsx';
import { SyncStatus } from './SyncStatus.tsx';
import { WeekStrip } from './WeekStrip.tsx';

function Ring({ date }: { date: string }) {
  const boxes = selectBoxes(useDayTasks(date));
  return <ProgressRing done={boxes.filter((t) => t.done).length} total={boxes.length} />;
}

function MonthButton({ date, open, onToggle }: { date: string; open: boolean; onToggle: () => void }) {
  return (
    <button type="button" className={`mpb${open ? ' on' : ''}`} aria-expanded={open} onClick={onToggle}>
      {monthYear(date)}
      <IconChevronDown />
    </button>
  );
}

function GearButton() {
  const openSheet = useUi((s) => s.openSheet);
  return (
    <button
      type="button"
      className="gear"
      aria-label="Ajustes"
      onClick={() => openSheet({ kind: 'settings' })}
    >
      <IconGear />
    </button>
  );
}

/** Header of the mobile "Hoy" tab: month dropdown, relative label, day title, ring, gear, week strip. */
export function MobileDayHeader() {
  const selected = useUi((s) => s.selected);
  const selectDay = useUi((s) => s.selectDay);
  const today = useClock((s) => s.today);
  const [open, setOpen] = useState(false);
  const rel = relativeLabel(selected, today);
  const pick = (d: string) => {
    selectDay(d);
    setOpen(false);
  };
  return (
    <>
      <header className="hd">
        <div>
          <small>
            <MonthButton date={selected} open={open} onToggle={() => setOpen(!open)} />
            {rel === monthName(selected) ? '' : ` · ${rel}`}
          </small>
          <h2>{dayLabel(selected)}</h2>
        </div>
        <div className="hdr">
          <SyncStatus />
          <Ring date={selected} />
          <GearButton />
        </div>
      </header>
      {open && <MonthPicker selected={selected} today={today} onSelect={pick} />}
      <WeekStrip selected={selected} today={today} onSelect={selectDay} />
    </>
  );
}

/** Date dropdown used by the mobile Brain dump and Review tabs (toggles an inline week strip). */
export function DateDropdown({ title }: { title: string }) {
  const selected = useUi((s) => s.selected);
  const selectDay = useUi((s) => s.selectDay);
  const today = useClock((s) => s.today);
  const [open, setOpen] = useState(false);
  const rel = relativeLabel(selected, today);
  return (
    <>
      <header className="hd">
        <div>
          <button
            type="button"
            className={`dsel${open ? ' on' : ''}`}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {rel === monthName(selected) ? '' : `${rel} · `}
            {dayLabel(selected)}
            <IconChevronDown />
          </button>
          <h2>{title}</h2>
        </div>
        <div className="hdr">
          <SyncStatus />
        </div>
      </header>
      {open && (
        <div className="calx">
          <WeekStrip
            selected={selected}
            today={today}
            onSelect={(d) => {
              selectDay(d);
              setOpen(false);
            }}
          />
        </div>
      )}
    </>
  );
}

/** Desktop header: brand, title with month picker, ring, "Hoy", gear, then the week strip with arrows. */
export function DesktopDayHeader() {
  const selected = useUi((s) => s.selected);
  const selectDay = useUi((s) => s.selectDay);
  const today = useClock((s) => s.today);
  const [open, setOpen] = useState(false);
  const pick = (d: string) => {
    selectDay(d);
    setOpen(false);
  };
  return (
    <>
      <header className="dtop">
        <div className="brand">
          <span className="logo" />
          Timebly
        </div>
        <div className="dtitle">
          <h2>{dayLabel(selected)}</h2>
          <small>
            <MonthButton date={selected} open={open} onToggle={() => setOpen(!open)} />
          </small>
          {open && <MonthPicker selected={selected} today={today} onSelect={pick} />}
        </div>
        <SyncStatus />
        <Ring date={selected} />
        <button type="button" className="today" onClick={() => selectDay(today)}>
          Hoy
        </button>
        <GearButton />
      </header>
      <div className="wkw">
        <button
          type="button"
          className="arw"
          aria-label="Semana anterior"
          onClick={() => selectDay(addDays(selected, -7))}
        >
          <IconChevronLeft />
        </button>
        <WeekStrip selected={selected} today={today} onSelect={selectDay} />
        <button
          type="button"
          className="arw"
          aria-label="Semana siguiente"
          onClick={() => selectDay(addDays(selected, 7))}
        >
          <IconChevronRight />
        </button>
      </div>
    </>
  );
}
