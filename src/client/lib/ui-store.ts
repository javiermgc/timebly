import { create } from 'zustand';
import { localToday } from '../../shared/time.ts';

export type SheetState =
  | { kind: 'edit'; id: string }
  | { kind: 'box'; id: string }
  | { kind: 'slot'; startMin: number }
  | { kind: 'settings' }
  | { kind: 'import' }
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

interface UiState {
  selected: string;
  sheet: SheetState | null;
  tab: Tab;
  timelineView: TimelineView;
  /** Bumped to ask the brain dump input to take focus. */
  focusAdd: number;
  selectDay: (date: string) => void;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  setTab: (t: Tab) => void;
  setTimelineView: (v: TimelineView) => void;
  requestAddFocus: () => void;
}

export const useUi = create<UiState>((set) => ({
  selected: localToday(new Date()),
  sheet: null,
  tab: 'hoy',
  timelineView: typeof localStorage === 'undefined' ? 'extended' : readTlv(),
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
  requestAddFocus: () => set((s) => ({ focusAdd: s.focusAdd + 1 })),
}));
