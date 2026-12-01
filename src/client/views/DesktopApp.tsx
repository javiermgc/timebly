import { useEffect } from 'react';
import { addDays } from '../../shared/time.ts';
import { DesktopDayHeader } from '../components/DayHeader.tsx';
import { useUi } from '../lib/ui-store.ts';

/** ←/→ change day (ignored while typing). */
function useDayKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || useUi.getState().sheet) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const { selected, selectDay } = useUi.getState();
      selectDay(addDays(selected, e.key === 'ArrowLeft' ? -1 : 1));
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

export function DesktopApp() {
  useDayKeys();
  return (
    <div className="dk">
      <DesktopDayHeader />
      <div className="dgrid">
        <div className="col" />
        <div className="card" />
        <div className="col" />
      </div>
    </div>
  );
}
