import { AddTaskForm } from '../components/AddTaskForm.tsx';
import { BrainDump } from '../components/BrainDump.tsx';
import { DateDropdown, MobileDayHeader } from '../components/DayHeader.tsx';
import { TabBar } from '../components/TabBar.tsx';
import { TopThree } from '../components/TopThree.tsx';
import { useClock } from '../lib/clock.ts';
import { useDayTasks } from '../lib/hooks.ts';
import { useUi } from '../lib/ui-store.ts';

function TodayView() {
  const selected = useUi((s) => s.selected);
  const today = useClock((s) => s.today);
  return (
    <>
      <MobileDayHeader />
      <section>
        <h3>
          Top 3 {selected === today ? 'de hoy' : 'del día'}
          <span>Lo que sí o sí</span>
        </h3>
        <TopThree date={selected} checkable />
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
        Vacía la cabeza aquí. Cuando una tarea recibe su caja, se tacha. Toca una tarea para editarla o deslízala a la
        izquierda.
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
  return (
    <>
      <DateDropdown title="Review del día" />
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
