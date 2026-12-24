import { Link } from "react-router-dom";
import { serverNow } from "../lib/api";
import { date } from "../lib/format";
import type { CharacterSummary } from "../lib/types";
import { Card, Icon } from "./ui";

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

/** The next few birthdays, for the dashboard. */
export function BirthdayTeaser({ characters }: { characters: CharacterSummary[] }) {
  if (!characters.length) return null;
  const now = serverNow();
  const waiting = characters.filter((c) => c.birthday.waitingSince).length;
  return (
    <Card title="Next birthdays" aside={<Link to="/birthdays">All birthdays</Link>}>
      <ul className="roster">
        {byBirthday(characters)
          .slice(0, 3)
          .map((c) => (
            <li key={c.name}>
              <Link to="/birthdays">
                <Icon src={c.icon} name={c.name} size={40} />
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {daysUntil(c.birthday.at, now)}, turns {c.birthday.turns}
                  </small>
                </span>
              </Link>
            </li>
          ))}
      </ul>
      {waiting > 0 && (
        <p className="muted">
          {waiting === 1 ? "1 character has" : `${waiting} characters have`} a gift waiting in the mail.
        </p>
      )}
    </Card>
  );
}

export const birthdayDate = (at: number) => date(new Date(at).toISOString());
