import { create } from 'zustand';
import type { Notice } from '../../shared/types.ts';
import { S } from './strings.ts';

export const TOAST_MS = 6000;

export interface ToastState {
  key: number;
  message: string;
  action?: { label: string; run: () => void | Promise<void> };
  startedAt: number;
}

export const useToast = create<{ toast: ToastState | null }>(() => ({ toast: null }));

let timer: ReturnType<typeof setTimeout> | undefined;
let key = 0;

export function showToast(message: string, undo?: () => void | Promise<void>, label: string = S.undo): void {
  clearTimeout(timer);
  useToast.setState({
    toast: { key: ++key, message, action: undo ? { label, run: undo } : undefined, startedAt: Date.now() },
  });
  timer = setTimeout(() => useToast.setState({ toast: null }), TOAST_MS);
}

export function hideToast(): void {
  clearTimeout(timer);
  useToast.setState({ toast: null });
}

/** Shows a sync notice; `restore` is offered for tasks deleted on another device. */
export function showNotice(n: Notice, restore: (taskId: string) => void | Promise<void>): void {
  const message = S.notice[n.kind](n.title);
  if (n.kind === 'edited_deleted') showToast(message, () => restore(n.taskId), S.restore);
  else showToast(message);
}
