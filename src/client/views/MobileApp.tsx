import { AddTaskForm } from '../components/AddTaskForm.tsx';
import { BrainDump } from '../components/BrainDump.tsx';
import { DateDropdown, MobileDayHeader } from '../components/DayHeader.tsx';
import { EmptyDay } from '../components/EmptyDay.tsx';
import { PendingBanner } from '../components/PendingBanner.tsx';
import { ReviewPanel } from '../components/ReviewPanel.tsx';
import { TabBar } from '../components/TabBar.tsx';
import { TopThree } from '../components/TopThree.tsx';
import { MobileTimeline } from '../timeline/MobileTimeline.tsx';
import { useClock } from '../lib/clock.ts';
import { useDayTasks } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';

function TimelineToggle() {
  const view = useUi((s) => s.timelineView);
  const set = useUi((s) => s.setTimelineView);
  return (
    <div className="tlt" role="group" aria-label="Vista del timeline">
      <button type="button" aria-pressed={view === 'compact'} onClick={() => set('compact')}>
        Compacta
      </button>
      <button type="button" aria-pressed={view !== 'compact'} onClick={() => set('extended')}>
        Extendida
      </button>
    </div>
  );
}

function TodayView() {
  const selected = useUi((s) => s.selected);
  const today = useClock((s) => s.today);
  const tasks = useDayTasks(selected);
  return (
    <>
      <MobileDayHeader />
      {selected === today && <PendingBanner />}
      {tasks.length ? (
        <section>
          <h3>
            Top 3 {selected === today ? 'de hoy' : 'del día'}
            <span>Lo que sí o sí</span>
          </h3>
          <TopThree date={selected} checkable />
        </section>
      ) : (
        <EmptyDay date={selected} />
      )}
      <section>
        <h3>
          Plan del día
          <TimelineToggle />
        </h3>
        <MobileTimeline date={selected} />
      </section>
    </>
  );
}

function DumpView() {
  const selected = useUi((s) => s.selected);
  const tasks = useDayTasks(selected);
  const boxed = tasks.filter((t) => t.startMin != null).length;
  return (
    <>
      <DateDropdown title="Brain dump" />
      <p className="sub">
        Vacía la cabeza aquí. Cuando una tarea recibe su caja, se tacha. Toca una tarea para editarla o
        deslízala a la izquierda.
      </p>
      <AddTaskForm date={selected} />
      <section>
        <h3>
          Top 3<span>Marca ★ hasta tres</span>
        </h3>
        <TopThree date={selected} checkable={false} />
      </section>
      <section>
        <h3>
          Todas las tareas
          <span>
            {tasks.length} · {boxed} con caja
          </span>
        </h3>
        <BrainDump date={selected} desktop={false} />
      </section>
    </>
  );
}

function ReviewView() {
  const selected = useUi((s) => s.selected);
  return (
    <>
      <DateDropdown title="Review del día" />
      <p className="sub">Lo que no se hizo pasa al brain dump de mañana, sin hora asignada.</p>
      <ReviewPanel date={selected} />
    </>
  );
}

export function MobileApp() {
  const tab = useUi((s) => s.tab);
  return (
    <>
      <div className="mobile">
        {tab === 'hoy' && <TodayView />}
        {tab === 'plan' && <DumpView />}
        {tab === 'review' && <ReviewView />}
      </div>
      <TabBar />
    </>
  );
}
