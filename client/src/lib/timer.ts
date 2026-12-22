import type { GameEvent } from "./types";

const MINUTE = 60_000;
const DAY = 86_400_000;

export interface Occurrence { event: GameEvent; start: number; end: number }

const utcMidnight = (time: number) => Math.floor(time / DAY) * DAY;

/** Every run of these events that overlaps the window, earliest first. */
export function occurrences(events: GameEvent[], from: number, to: number): Occurrence[] {
  const found: Occurrence[] = [];
  // Start a day early, since something may have begun before midnight and still be going.
  for (let day = utcMidnight(from) - DAY; day < to; day += DAY) {
    for (const event of events) {
      for (const minute of event.starts) {
        const start = day + minute * MINUTE;
        const end = start + event.minutes * MINUTE;
        if (start < to && end > from) found.push({ event, start, end });
      }
    }
  }
  return found.sort((a, b) => a.start - b.start || a.event.name.localeCompare(b.event.name));
}

export const happeningNow = (events: GameEvent[], now: number) =>
  occurrences(events, now, now + 1).sort((a, b) => a.end - b.end);

export const comingUp = (events: GameEvent[], now: number, within: number) =>
  occurrences(events, now, now + within).filter((run) => run.start > now);

export function nextStart(event: GameEvent, now: number): number {
  const midnight = utcMidnight(now);
  const later = event.starts.map((m) => midnight + m * MINUTE).find((start) => start > now);
  return later ?? midnight + DAY + event.starts[0]! * MINUTE;
}

/** Runs whose reminder time falls in (since, now]. */
export function dueReminders(events: GameEvent[], since: number, now: number, leadMinutes: number): Occurrence[] {
  const lead = leadMinutes * MINUTE;
  return occurrences(events, since + lead, now + lead + 1).filter((run) => run.start > since + lead && run.start <= now + lead);
}
