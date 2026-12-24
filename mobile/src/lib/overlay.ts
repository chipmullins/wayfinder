import { useSyncExternalStore, type ReactNode } from "react";

/** One sheet and one short message can sit on top of whatever screen is open. */
interface Overlay {
  sheet: { key: number; label: string; content: ReactNode } | null;
  message: string | null;
}
let overlay: Overlay = { sheet: null, message: null };
const listeners = new Set<() => void>();

function set(change: Partial<Overlay>) {
  overlay = { ...overlay, ...change };
  listeners.forEach((listener) => listener());
}

export const useOverlay = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => overlay,
  );

let count = 0;
export const showSheet = (label: string, content: ReactNode) => set({ sheet: { key: ++count, label, content } });
export const closeSheet = () => set({ sheet: null });

let timer: ReturnType<typeof setTimeout>;
export function toast(message: string) {
  clearTimeout(timer);
  set({ message });
  timer = setTimeout(() => set({ message: null }), 2500);
}
