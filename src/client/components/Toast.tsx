import { hideToast, TOAST_MS, useToast } from '../lib/toast.ts';

export function Toast() {
  const toast = useToast((s) => s.toast);
  // The live region is always mounted, so open dialogs never hide it from assistive tech or the pointer.
  return <div aria-live="polite">{toast && <ToastBody key={toast.key} toast={toast} />}</div>;
}

function ToastBody({ toast }: { toast: NonNullable<ReturnType<typeof useToast.getState>['toast']> }) {
  return (
    <div id="toast" role="status">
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
