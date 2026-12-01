import { hideToast, TOAST_MS, useToast } from '../lib/toast.ts';

export function Toast() {
  const toast = useToast((s) => s.toast);
  if (!toast) return null;
  return (
    <div id="toast" role="status" key={toast.key}>
      <span>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          onClick={() => {
            const run = toast.action!.run;
            hideToast();
            void run();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <i className="tbar" style={{ animationDuration: `${TOAST_MS}ms` }} />
    </div>
  );
}
