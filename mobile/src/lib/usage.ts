import Constants from "expo-constants";
import { useGlobalSearchParams, useSegments } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { api } from "./api";
import { usePrefs } from "./prefs";

/** The website's name for each screen. Names, searches and ids are never part of it. */
const PAGES: Record<string, string> = {
  trade: "trading-post",
  raids: "raids-dungeons",
};
/** What the admin's statistics call them. */
export const PAGE_NAMES: Record<string, string> = {
  dashboard: "Dashboard",
  plan: "Play planner",
  dailies: "Dailies",
  weeklies: "Weeklies",
  "raids-dungeons": "Raids & dungeons",
  characters: "Characters",
  birthdays: "Birthdays",
  achievements: "Achievements",
  storage: "Bank & storage",
  wallet: "Wallet",
  value: "Account value",
  "trading-post": "Trading Post",
  progress: "Progress",
  goals: "Goals",
  goal: "One goal",
  search: "Search",
  events: "Event timer",
  map: "World map",
  alerts: "Alerts (app)",
  account: "Account menu (app)",
  settings: "Settings",
  connect: "Connect an account",
  welcome: "Sign in",
  other: "Other",
};
const TODAY = new Set(["dailies", "weeklies", "raids"]);

export function pageOf(segments: readonly string[], view: unknown): string | null {
  const parts = segments.filter((part) => !part.startsWith("("));
  if (parts[0] === "admin" || parts[0] === "reset") return null;
  if (!parts.length) return typeof view === "string" && TODAY.has(view) ? (PAGES[view] ?? view) : "dashboard";
  const [first, ...rest] = (parts[0] === "account" || parts[0] === "guest") && parts[1] ? parts.slice(1) : parts;
  if (first === "goals" && rest.length) return "goal";
  return PAGES[first!] ?? first!;
}

const uuid = () =>
  "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16);
    return (c === "x" ? n : (n & 3) | 8).toString(16);
  });

const NEW_VISIT_AFTER = 30 * 60_000;
const REPORT_EVERY = 60_000;
let visit = uuid();
let leftAt = 0;
let view: { id: string; page: string; seen: number; since: number | null } | null = null;

function report() {
  if (!view) return;
  const { id, page, seen, since } = view;
  const seconds = Math.round((seen + (since ? Date.now() - since : 0)) / 1000);
  const body = { visit, platform: Platform.OS, version: Constants.expoConfig?.version, views: [{ id, page, seconds }] };
  // Counting visits should never get in anyone's way.
  void api("/usage", "POST", body).catch(() => {});
}

function pause() {
  if (!view?.since) return;
  view = { ...view, seen: view.seen + Date.now() - view.since, since: null };
  leftAt = Date.now();
  report();
}

function open(page: string | null) {
  pause();
  view = page ? { id: uuid(), page, seen: 0, since: Date.now() } : null;
  report();
}

/**
 * Counts which screens are used and for how long, for the admin's statistics. Only for signed-in players,
 * who were told about it when they signed up and can turn it off in Settings.
 */
export function useUsage(signedIn: boolean) {
  const { counted } = usePrefs();
  const segments = useSegments();
  const { view: shown } = useGlobalSearchParams();
  const page = signedIn && counted ? pageOf(segments, shown) : null;
  useEffect(() => open(page), [page]);
  useEffect(() => {
    const timer = setInterval(() => view?.since && report(), REPORT_EVERY);
    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") return pause();
      if (state !== "active" || !view || view.since) return;
      if (Date.now() - leftAt > NEW_VISIT_AFTER) {
        visit = uuid();
        view = { ...view, id: uuid(), seen: 0 };
      }
      view = { ...view, since: Date.now() };
    });
    return () => {
      clearInterval(timer);
      app.remove();
    };
  }, []);
}
