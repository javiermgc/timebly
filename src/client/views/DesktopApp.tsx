import { useEffect } from 'react';
import { addDays } from '../../shared/time.ts';
import { AddTaskForm } from '../components/AddTaskForm.tsx';
import { BrainDump } from '../components/BrainDump.tsx';
import { DesktopDayHeader } from '../components/DayHeader.tsx';
import { TopThree } from '../components/TopThree.tsx';
import { useDayTasks } from '../lib/hooks.ts';
import { DesktopGrid } from '../timeline/DesktopGrid.tsx';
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
  const selected = useUi((s) => s.selected);
  const tasks = useDayTasks(selected);
  return (
    <div className="dk">
      <DesktopDayHeader />
      <div className="dgrid">
        <div className="col">
          <div className="card">
            <h3>
              Top 3<span>Lo que sí o sí</span>
            </h3>
            <TopThree date={selected} checkable />
          </div>
          <div className="card">
            <h3>
              Brain dump<span>{tasks.length} tareas</span>
            </h3>
            <AddTaskForm date={selected} />
            <BrainDump date={selected} desktop />
          </div>
        </div>
        <div className="card">
          <h3>
            <b className="nw">Cajas de tiempo</b>
            <span className="hint">Arrastra para mover · tira del borde inferior para cambiar la duración</span>
          </h3>
          <DesktopGrid date={selected} />
        </div>
        <div className="col" />
      </div>
    </div>
  );
}
