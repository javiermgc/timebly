export const PALETTE = ['coral', 'sky', 'sage', 'sand', 'lilac'] as const;
export type Color = (typeof PALETTE)[number];

/** All synced fields of a task. */
export interface TaskFields {
  date: string;
  title: string;
  startMin: number | null;
  lengthMin: number;
  color: Color;
  done: boolean;
  top: boolean;
  carried: boolean;
  /** Day the task was first left undone before being carried forward; null when not carried. */
  carriedFrom: string | null;
  dropped: boolean;
  createdAt: string;
}
export type TaskField = keyof TaskFields;
export const TASK_FIELDS: readonly TaskField[] = [
  'date',
  'title',
  'startMin',
  'lengthMin',
  'color',
  'done',
  'top',
  'carried',
  'carriedFrom',
  'dropped',
  'createdAt',
];

/** What the UI works with: a live (non-dropped) task. */
export interface Task extends Omit<TaskFields, 'dropped'> {
  id: string;
}

/** What is stored and synced: every field plus the clock of its last write. */
export interface TaskRecord extends TaskFields {
  id: string;
  clocks: Partial<Record<TaskField, string>>;
}

export interface Settings {
  dayStartHour: number;
  dayEndHour: number;
  defaultDuration: number;
  snap: 5 | 15 | 30;
  reviewReminder: boolean;
  reviewHour: number;
  notifyBoxStart: boolean;
  theme: 'dark' | 'light';
  /** 1 = Monday, 0 = Sunday. */
  weekStart: 0 | 1;
  timeFormat: '24h' | '12h';
}
export type SettingsKey = keyof Settings;

export const DEFAULT_SETTINGS: Settings = {
  dayStartHour: 5,
  dayEndHour: 24,
  defaultDuration: 60,
  snap: 15,
  reviewReminder: true,
  reviewHour: 21,
  notifyBoxStart: true,
  theme: 'dark',
  weekStart: 1,
  timeFormat: '24h',
};

export interface SettingsRecord {
  values: Settings;
  clocks: Partial<Record<SettingsKey, string>>;
}

export interface TaskOp {
  opId: string;
  hlc: string;
  entity: 'task';
  id: string;
  fields: Partial<TaskFields>;
}
export interface SettingsOp {
  opId: string;
  hlc: string;
  entity: 'settings';
  fields: Partial<Settings>;
}
export type Op = TaskOp | SettingsOp;

export type NoticeKind = 'overlap' | 'top_limit' | 'out_of_range' | 'edited_deleted';
export interface Notice {
  kind: NoticeKind;
  taskId: string;
  title: string;
  conflictWith?: string;
}

export interface DaySummary {
  date: string;
  count: number;
  dots: Color[];
}

/** Minimal shape needed by the scheduling helpers. */
export interface Placed {
  id?: string;
  startMin: number | null;
  lengthMin: number;
}

export const toTask = (r: TaskRecord): Task => {
  const { clocks: _c, dropped: _d, ...task } = r;
  return task;
};
