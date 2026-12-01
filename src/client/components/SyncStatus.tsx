import { useSyncStatus } from '../lib/hooks.ts';
import { S } from '../lib/strings.ts';

/** Discreet sync indicator; renders nothing when everything is synced. */
export function SyncStatus() {
  const { status, pending, online } = useSyncStatus();
  if (!online || status === 'offline') {
    return (
      <span className="sync off" role="status">
        <i aria-hidden="true" />
        {S.offline(pending)}
      </span>
    );
  }
  if (pending > 0 && status === 'syncing') {
    return (
      <span className="sync" role="status">
        <i aria-hidden="true" />
        {S.syncing}
      </span>
    );
  }
  return null;
}
