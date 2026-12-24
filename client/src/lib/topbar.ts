import { useSyncExternalStore } from "react";

export type TopBarStyle = "mixed" | "ribbons";

const KEY = "wayfinder.topbar";
const CHANGED = "topbar-changed";

const read = (): TopBarStyle => (localStorage.getItem(KEY) === "ribbons" ? "ribbons" : "mixed");

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const useTopBarStyle = () => useSyncExternalStore(subscribe, read);

export function setTopBarStyle(style: TopBarStyle) {
  localStorage.setItem(KEY, style);
  window.dispatchEvent(new Event(CHANGED));
}
