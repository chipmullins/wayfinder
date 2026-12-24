import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import type { PlanLength } from "@shared/plan";

export type Topic = "trades" | "prices" | "daily" | "weekly" | "birthdays" | "news";
export const ALL_TOPICS: Topic[] = ["trades", "prices", "daily", "weekly", "birthdays", "news"];

/** Choices that belong to this phone rather than to the account. */
export interface Prefs {
  account: string | null;
  /** Null until the player has answered the first question about alerts. */
  alerts: boolean | null;
  lead: 0 | 5 | 10 | 15;
  topics: Topic[];
  plan: { minutes: PlanLength; pvp: boolean; wvw: boolean };
  currency: number | null;
  reset: "stroke" | "ribbon";
  /** Whether the screens used on this phone get counted. */
  counted: boolean;
  dismissed: string[];
}

const KEY = "mistlog.prefs";
let prefs: Prefs = {
  account: null,
  alerts: null,
  lead: 10,
  topics: ALL_TOPICS,
  plan: { minutes: 60, pvp: false, wvw: false },
  currency: null,
  reset: "stroke",
  counted: true,
  dismissed: [],
};
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const getPrefs = () => prefs;
export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs);

export function setPrefs(change: Partial<Prefs>) {
  prefs = { ...prefs, ...change };
  listeners.forEach((listener) => listener());
  void AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => {});
}

export async function loadPrefs() {
  try {
    prefs = { ...prefs, ...JSON.parse((await AsyncStorage.getItem(KEY)) ?? "{}") };
  } catch {
    // Unreadable choices aren't worth stopping for, so start with the usual ones.
  }
}
