export const number = (value: number) => value.toLocaleString("en-US");

export function countdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export function roughly(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${days}d ${hours}h`;
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function ago(time: string | null, now: number): string {
  if (!time) return "not synced yet";
  const minutes = Math.floor((now - Date.parse(time)) / 60_000);
  return minutes < 1 ? "synced just now" : `synced ${roughly(now - Date.parse(time))} ago`;
}

export function since(time: string, now: number): string {
  const elapsed = now - Date.parse(time);
  return elapsed < 60_000 ? "just now" : `${roughly(elapsed)} ago`;
}

export const clock = (time: number) => new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const date = (value: string) =>
  new Date(value).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" });
export const dateTime = (value: string) =>
  new Date(value).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const hours = (seconds: number) => `${number(Math.floor(seconds / 3600))} h`;
export const percent = (value: number, max: number) => (max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0);

/** Opens the page when the title matches and searches otherwise. */
export const wikiUrl = (title: string) =>
  `https://wiki.guildwars2.com/index.php?title=Special:Search&go=Go&search=${encodeURIComponent(title)}`;
