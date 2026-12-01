import { DateDropdown, MobileDayHeader } from '../components/DayHeader.tsx';
import { TabBar } from '../components/TabBar.tsx';
import { useUi } from '../lib/ui-store.ts';

function TodayView() {
  return (
    <>
      <MobileDayHeader />
    </>
  );
}

function DumpView() {
  return (
    <>
      <DateDropdown title="Brain dump" />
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
