import { useUi } from '../lib/ui-store.ts';
import { EditTaskSheet } from './EditTaskSheet.tsx';

/** Renders the sheet currently open, if any. */
export function SheetHost() {
  const sheet = useUi((s) => s.sheet);
  if (!sheet) return null;
  switch (sheet.kind) {
    case 'edit':
      return <EditTaskSheet key={sheet.id} id={sheet.id} />;
    default:
      return null;
  }
}
