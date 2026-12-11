import { useUi } from '../lib/ui-store.ts';
import { BoxSheet } from './BoxSheet.tsx';
import { EditTaskSheet } from './EditTaskSheet.tsx';
import { ImportSheet } from './ImportSheet.tsx';
import { PendingSheet } from './PendingSheet.tsx';
import { SettingsSheet } from './SettingsSheet.tsx';
import { SlotSheet } from './SlotSheet.tsx';

/** Renders the sheet currently open, if any. */
export function SheetHost() {
  const sheet = useUi((s) => s.sheet);
  if (!sheet) return null;
  switch (sheet.kind) {
    case 'edit':
      return <EditTaskSheet key={sheet.id} id={sheet.id} />;
    case 'box':
      return <BoxSheet key={sheet.id} id={sheet.id} />;
    case 'slot':
      return <SlotSheet key={sheet.startMin} startMin={sheet.startMin} />;
    case 'settings':
      return <SettingsSheet />;
    case 'import':
      return <ImportSheet />;
    case 'pending':
      return <PendingSheet />;
    default:
      return null;
  }
}
