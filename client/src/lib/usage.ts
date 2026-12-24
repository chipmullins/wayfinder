import { useEffect } from "react";

const VISIT_KEY = "mistlog.visit";
const VISIT_ENDS_AFTER = 30 * 60_000;
const REPORT_EVERY = 60_000;
// Pages people only pass through, such as a redirect, aren't counted.
const SETTLE = 1000;

/** The names the server knows. They stand in for the address, which can hold character names and searches. */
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

const NOT_ADDRESSES = ["other", "alerts", "account"];

/** Null for pages that aren't counted, such as the admin panel. */
export function pageFor(pathname: string, signedIn: boolean): string | null {
  const [first = "", second] = pathname.split("/").filter(Boolean);
  if (first === "reset" || first === "admin" || first === "privacy") return null;
  if (!signedIn && first !== "events" && first !== "map") return "welcome";
  if (!first) return "dashboard";
  if (first === "goals" && second) return "goal";
  return Object.hasOwn(PAGE_NAMES, first) && !NOT_ADDRESSES.includes(first) ? first : null;
}

/** One visit per tab, until it has been left alone for half an hour. Nothing is kept once the tab closes. */
function currentVisit(): string {
  const [id, last] = sessionStorage.getItem(VISIT_KEY)?.split(" ") ?? [];
  const visit = id && Date.now() - Number(last) < VISIT_ENDS_AFTER ? id : crypto.randomUUID();
  sessionStorage.setItem(VISIT_KEY, `${visit} ${Date.now()}`);
  return visit;
}

function referrer(): string | undefined {
  if (!URL.canParse(document.referrer)) return undefined;
  const { hostname } = new URL(document.referrer);
  return hostname === location.hostname ? undefined : hostname;
}

export function usePageViews(page: string | null) {
  useEffect(() => {
    // Browsers only offer this on secure addresses.
    if (!page || !crypto.randomUUID) return;
    const id = crypto.randomUUID();
    const visit = currentVisit();
    let started = false;
    let shown = 0;
    let since = document.hidden ? null : Date.now();
    const report = () => {
      if (!started) return;
      sessionStorage.setItem(VISIT_KEY, `${visit} ${Date.now()}`);
      const seconds = Math.round((shown + (since ? Date.now() - since : 0)) / 1000);
      // Lets the last report finish after the tab is closed. Losing one now and then is fine.
      void fetch("/api/usage", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visit, platform: "web", referrer: referrer(), views: [{ id, page, seconds }] }),
      }).catch(() => {});
    };
    const settle = setTimeout(() => {
      started = true;
      report();
    }, SETTLE);
    const timer = setInterval(() => since && report(), REPORT_EVERY);
    const onVisibility = () => {
      if (document.hidden) {
        report();
        shown += since ? Date.now() - since : 0;
        since = null;
      } else since ??= Date.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearTimeout(settle);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      report();
    };
  }, [page]);
}
