import { create } from 'zustand';
import { localToday } from '../../shared/time.ts';

export type SheetState =
  | { kind: 'edit'; id: string }
  | { kind: 'box'; id: string }
  | { kind: 'slot'; startMin: number }
  | { kind: 'settings' }
  | { kind: 'pending' };
export type Tab = 'hoy' | 'plan' | 'review';
export type TimelineView = 'compact' | 'extended';

const TLV_KEY = 'timebly.tlv';
const readTlv = (): TimelineView => {
  try {
    return localStorage.getItem(TLV_KEY) === 'compact' ? 'compact' : 'extended';
  } catch {
    return 'extended';
  }
};

const TOP_KEY = 'timebly.top3Collapsed';
const readTopCollapsed = (): boolean => {
  try {
    return localStorage.getItem(TOP_KEY) === '1';
  } catch {
    return false;
  }
};

interface UiState {
  selected: string;
  sheet: SheetState | null;
  tab: Tab;
  timelineView: TimelineView;
  /** Mobile "Hoy" view: the Top 3 shows as a one-line summary. Per device, not synced. */
  topCollapsed: boolean;
  /** Bumped to ask the brain dump input to take focus. */
  focusAdd: number;
  selectDay: (date: string) => void;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  setTab: (t: Tab) => void;
  setTimelineView: (v: TimelineView) => void;
  setTopCollapsed: (collapsed: boolean) => void;
  requestAddFocus: () => void;
}

export const useUi = create<UiState>((set) => ({
  selected: localToday(new Date()),
  sheet: null,
  tab: 'hoy',
  timelineView: typeof localStorage === 'undefined' ? 'extended' : readTlv(),
  topCollapsed: typeof localStorage === 'undefined' ? false : readTopCollapsed(),
  focusAdd: 0,
  selectDay: (selected) => set({ selected, sheet: null }),
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  setTab: (tab) => set({ tab }),
  setTimelineView: (timelineView) => {
    try {
      localStorage.setItem(TLV_KEY, timelineView);
    } catch {
      /* storage unavailable */
    }
    set({ timelineView });
  },
  setTopCollapsed: (topCollapsed) => {
    try {
      localStorage.setItem(TOP_KEY, topCollapsed ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
    set({ topCollapsed });
  },
  requestAddFocus: () => set((s) => ({ focusAdd: s.focusAdd + 1 })),
}));
