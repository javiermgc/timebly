export function ProgressRing({ done, total }: { done: number; total: number }) {
  const p = total ? done / total : 0;
  return (
    <div className="ring" title="Cajas completadas">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle className="rb" cx="20" cy="20" r="16" />
        <circle
          className="rf"
          cx="20"
          cy="20"
          r="16"
          strokeDasharray={`${(p * 100.5).toFixed(1)} 100.5`}
          transform="rotate(-90 20 20)"
        />
      </svg>
      <span>
        {done}/{total}
      </span>
    </div>
  );
}
