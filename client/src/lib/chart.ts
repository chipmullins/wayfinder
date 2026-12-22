export interface Point { day: string; value: number }

const DAY = 86_400_000;

/** Game days run from reset to reset, so they're read as UTC everywhere. */
export const dayTime = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Round numbers that cover the range, about `count` of them. */
export function ticks(low: number, high: number, count = 4): number[] {
  if (low === high) {
    const pad = Math.max(1, Math.abs(low) * 0.01);
    return ticks(Math.max(0, low - pad), high + pad, count);
  }
  const rough = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  // Multiplying whole numbers keeps 0.1 + 0.2 out of the labels.
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/** Up to `count` days, evenly spread and including the last. */
export function dayTicks(first: number, last: number, count: number): number[] {
  const days = Math.round((last - first) / DAY);
  const step = Math.max(1, Math.ceil(days / Math.max(1, count - 1)));
  const out: number[] = [];
  for (let time = last; time >= first; time -= step * DAY) out.unshift(time);
  return out;
}

/** Splits a line where days were missed, so the chart can show which parts are a guess. */
export function segments(points: Point[]): { points: Point[]; missed: boolean }[] {
  const out: { points: Point[]; missed: boolean }[] = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const missed = dayTime(b.day) - dayTime(a.day) > DAY;
    const open = out.at(-1);
    if (open && !missed && !open.missed) open.points.push(b);
    else out.push({ points: [a, b], missed });
  }
  return out;
}

/** The last `days` game days, or everything. */
export const inRange = <T extends { day: string }>(rows: T[], days: number, now: number): T[] =>
  days ? rows.filter((row) => dayTime(row.day) > now - days * DAY) : rows;

/** How much a number moved between its first and last reading, or null when there's nothing to compare. */
export function change<T>(rows: T[], pick: (row: T) => number | null): number | null {
  const values = rows.map(pick).filter((value) => value !== null);
  return values.length > 1 ? values.at(-1)! - values[0]! : null;
}
