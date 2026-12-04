import { useSyncExternalStore } from 'react';

export const DESKTOP_QUERY = '(min-width: 761px)';

const subscribe = (cb: () => void) => {
  const mq = matchMedia(DESKTOP_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

export const useIsDesktop = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => matchMedia(DESKTOP_QUERY).matches,
    () => true,
  );
