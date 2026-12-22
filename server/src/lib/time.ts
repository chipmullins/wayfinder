const DAY = 86_400_000;

/** Daily reset: 00:00 UTC. */
export function lastDailyReset(now = Date.now()): number {
  return Math.floor(now / DAY) * DAY;
}

/** Weekly reset: Monday 07:30 UTC. */
export function lastWeeklyReset(now = Date.now()): number {
  // 1970-01-05 was a Monday.
  const anchor = 4 * DAY + 7.5 * 3_600_000;
  return anchor + Math.floor((now - anchor) / (7 * DAY)) * 7 * DAY;
}

export const nextDailyReset = (now = Date.now()) => lastDailyReset(now) + DAY;
export const nextWeeklyReset = (now = Date.now()) => lastWeeklyReset(now) + 7 * DAY;
