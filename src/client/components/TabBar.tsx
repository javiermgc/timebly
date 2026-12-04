import { useUi, type Tab } from '../lib/ui-store.ts';
import { IconPlan, IconPlus, IconReview, IconToday } from './icons.tsx';

const TABS: [Tab, string, () => React.ReactNode][] = [
  ['hoy', 'Hoy', () => <IconToday />],
  ['plan', 'Brain dump', () => <IconPlan />],
  ['review', 'Review', () => <IconReview />],
];

export function TabBar() {
  const tab = useUi((s) => s.tab);
  const setTab = useUi((s) => s.setTab);
  const requestAddFocus = useUi((s) => s.requestAddFocus);
  return (
    <nav className="tb" aria-label="Secciones">
      <span className="tbg">
        <b />
        <i />
      </span>
      {TABS.map(([k, label, icon]) => (
        <button
          key={k}
          type="button"
          className={`t${tab === k ? ' on' : ''}`}
          aria-current={tab === k ? 'page' : undefined}
          onClick={() => setTab(k)}
        >
          {icon()}
          {label}
        </button>
      ))}
      <button
        type="button"
        className="fab"
        aria-label="Nueva tarea"
        onClick={() => {
          setTab('plan');
          requestAddFocus();
        }}
      >
        <IconPlus />
      </button>
    </nav>
  );
}
