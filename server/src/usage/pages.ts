/** Every page the website and the app report. Anything else is counted as "other". */
export const PAGES = [
  "dashboard",
  "plan",
  "dailies",
  "weeklies",
  "raids-dungeons",
  "characters",
  "birthdays",
  "achievements",
  "storage",
  "wallet",
  "value",
  "trading-post",
  "progress",
  "goals",
  "goal",
  "search",
  "events",
  "map",
  "alerts",
  "account",
  "settings",
  "connect",
  "welcome",
] as const;

/** Pages the website doesn't have. */
export const APP_PAGES: string[] = ["alerts", "account"];

export function describeBrowser(userAgent: string): { device: string; browser: string } {
  const device = /iPad|Tablet|Android(?!.*Mobile)/i.test(userAgent)
    ? "Tablet"
    : /Mobi|iPhone/i.test(userAgent)
      ? "Phone"
      : "Computer";
  // Most browsers also claim to be Chrome or Safari, so the order matters.
  const names: [RegExp, string][] = [
    [/Edg(e|A|iOS)?\//, "Edge"],
    [/OPR\/|Opera/, "Opera"],
    [/Firefox\/|FxiOS\//, "Firefox"],
    [/SamsungBrowser\//, "Samsung Internet"],
    [/Chrome\/|CriOS\//, "Chrome"],
    [/Safari\//, "Safari"],
  ];
  return { device, browser: names.find(([pattern]) => pattern.test(userAgent))?.[1] ?? "Other" };
}

export const isBot = (userAgent: string) => /bot|crawl|spider|slurp|headless|preview/i.test(userAgent);
