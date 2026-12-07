import * as Dialog from '@radix-ui/react-dialog';
import { Drawer } from 'vaul';
import type { ReactNode } from 'react';
import { useIsDesktop } from '../lib/layout.ts';

interface Props {
  label: string;
  full?: boolean;
  /** Stays pinned above the content while it scrolls. */
  header?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Bottom sheet on mobile (drag to dismiss), centered dialog on desktop. Focus trap and Esc included.
 * The content scrolls in its own box: Vaul sets `touch-action: none` on the drawer, so the drawer itself can't
 * be the scroller on touch screens.
 */
export function Sheet({ label, full, header, onClose, children }: Props) {
  const desktop = useIsDesktop();
  const cls = `sheet${full ? ' full' : ''}`;
  const change = (open: boolean) => !open && onClose();
  // Using the toast (e.g. "Deshacer") must not dismiss the sheet.
  const outside = (e: { target: EventTarget | null; preventDefault: () => void }) => {
    if ((e.target as HTMLElement | null)?.closest?.('#toast')) e.preventDefault();
  };
  const body = (
    <>
      {header}
      <div className="shsc">{children}</div>
    </>
  );
  if (desktop) {
    return (
      <Dialog.Root open onOpenChange={change}>
        <Dialog.Portal>
          <Dialog.Overlay className="shbg" />
          <Dialog.Content className={cls} aria-describedby={undefined} onInteractOutside={outside}>
            <Dialog.Title className="vh">{label}</Dialog.Title>
            {body}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Drawer.Root open onOpenChange={change}>
      <Drawer.Portal>
        <Drawer.Overlay className="shbg" />
        <Drawer.Content className={cls} aria-describedby={undefined} onInteractOutside={outside}>
          {!full && <span className="grab" />}
          <Drawer.Title className="vh">{label}</Drawer.Title>
          {body}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
