import { useDayTasks } from '../lib/hooks.ts';
import { DumpRow } from './DumpRow.tsx';

export function BrainDump({ date, desktop }: { date: string; desktop: boolean }) {
  const tasks = useDayTasks(date);
  if (!tasks.length) return <p className="mut">Nada por aquí. Escribe todo lo que tengas en la cabeza.</p>;
  return (
    <ul className="dl">
      {tasks.map((t) => (
        <DumpRow key={t.id} task={t} desktop={desktop} />
      ))}
    </ul>
  );
}
