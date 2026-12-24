import { date } from "@shared/format";
import type { CharacterSummary } from "@shared/types";

const DAY = 86_400_000;
const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** Counts calendar days, so tomorrow's birthday says tomorrow even when it's 30 hours away. */
export function daysUntil(at: number, now: number): string {
  const days = Math.round((midnight(at) - midnight(now)) / DAY);
  if (days <= 0) return "Today";
  return days === 1 ? "Tomorrow" : `In ${days} days`;
}

export const ordinal = (n: number) => {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};

export const byBirthday = (characters: CharacterSummary[]) =>
  [...characters].sort((a, b) => a.birthday.at - b.birthday.at);

export const birthdayDate = (at: number) => date(new Date(at).toISOString());
