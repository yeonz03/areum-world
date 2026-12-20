import { create } from "zustand";

interface AppUIState {
  toast: string | null;
  offline: boolean;
  showToast: (msg: string) => void;
  setOffline: (v: boolean) => void;
}

let toastTimer: number | undefined;

export const useAppStore = create<AppUIState>((set) => ({
  toast: null,
  offline: typeof navigator !== "undefined" ? !navigator.onLine : false,
  showToast: (msg) => {
    set({ toast: msg });
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => set({ toast: null }), 2800);
  },
  setOffline: (v) => set({ offline: v }),
}));
