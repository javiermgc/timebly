import { app } from '../lib/app.ts';
import { selectTops, useDayTasks } from '../lib/hooks.ts';
import { useIsDesktop } from '../lib/layout.ts';
import { useUi } from '../lib/ui-store.ts';
import { Check } from './icons.tsx';
import { TimeChip } from './TimeChip.tsx';
import { onActivateKey } from '../lib/a11y.ts';

export function TopThree({ date, checkable }: { date: string; checkable: boolean }) {
  const tops = selectTops(useDayTasks(date));
  const openSheet = useUi((s) => s.openSheet);
  const setTab = useUi((s) => s.setTab);
  const requestAddFocus = useUi((s) => s.requestAddFocus);
  const desktop = useIsDesktop();
  return (
    <>
      {[0, 1, 2].map((i) => {
        const t = tops[i];
        if (!t) {
          return (
            <button
              key={i}
              type="button"
              className="tr empty"
              onClick={() => {
                if (!desktop) setTab('plan');
                requestAddFocus();
              }}
            >
              <span className="n">{i + 1}</span>
              <span className="tt">Elige una prioridad con ★</span>
            </button>
          );
        }
        return (
          <div key={t.id} className={`tr${t.done ? ' dn' : ''}${checkable ? '' : ' nc'}`}>
            {checkable && (
              <button
                type="button"
                className="ck"
                aria-label="Marcar hecha"
                aria-pressed={t.done}
                onClick={() => app.toggleDone(t.id)}
              >
                <Check />
              </button>
            )}
            <span className="n">{i + 1}</span>
            <span
              className="tt et"
              role="button"
              tabIndex={0}
              onClick={() => openSheet({ kind: 'edit', id: t.id })}
              onKeyDown={onActivateKey(() => openSheet({ kind: 'edit', id: t.id }))}
            >
              {t.title}
            </span>
            <TimeChip task={t} />
          </div>
        );
      })}
    </>
  );
}
