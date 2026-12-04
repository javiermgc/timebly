import type { KeyboardEvent } from 'react';

/** Keyboard counterpart of onClick for non-button elements with role="button": Enter or Space activates. */
export function onActivateKey(activate: () => void) {
  return (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    activate();
  };
}
