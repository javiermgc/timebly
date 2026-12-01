import { hm } from '../../shared/time.ts';
import type { Task } from '../../shared/types.ts';

export function TimeChip({ task }: { task: Task }) {
  if (task.startMin == null) return <span className="chip">Sin caja</span>;
  return (
    <span className="chip c" style={{ '--c': `var(--${task.color})` } as React.CSSProperties}>
      <i>{hm(task.startMin)}</i>
      <i>{hm(task.startMin + task.lengthMin)}</i>
    </span>
  );
}
