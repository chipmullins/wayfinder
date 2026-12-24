import { Link } from "react-router-dom";
import { dateTime, number } from "../lib/format";
import type { AdminLogEntry, AdminStats } from "../lib/types";

const ACTIONS: Record<string, [string, string]> = {
  "reset-link": ["made a password reset link for", ""],
  "sign-out": ["signed", "out everywhere"],
  suspend: ["suspended", ""],
  unsuspend: ["lifted the suspension on", ""],
  "make-admin": ["made", "an admin"],
  "remove-admin": ["removed the admin role from", ""],
  delete: ["deleted", ""],
  announce: ["posted", ""],
  "end-announcement": ["ended", ""],
};

export function AdminLog({ entries }: { entries: AdminLogEntry[] }) {
  if (!entries.length) return <p className="muted">Nothing yet.</p>;
  const deleted = new Set(entries.filter((e) => e.action === "delete").map((e) => e.targetId));
  return (
    <ul className="log">
      {entries.map((entry) => {
        const [before, after] = ACTIONS[entry.action] ?? [entry.action, ""];
        return (
          <li key={entry.id}>
            <span>
              {entry.adminName} {before}{" "}
              {entry.action === "announce" || entry.action === "end-announcement" ? (
                <Link to="/admin/announcements">{entry.targetName}</Link>
              ) : deleted.has(entry.targetId) ? (
                <strong>{entry.targetName}</strong>
              ) : (
                <Link to={`/admin/users/${entry.targetId}`}>{entry.targetName}</Link>
              )}
              {after && ` ${after}`}
            </span>
            <small>{dateTime(entry.createdAt)}</small>
          </li>
        );
      })}
    </ul>
  );
}

// Days are counted in UTC, so format them that way too.
const day = (date: string) =>
  new Date(date).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" });

export function SignupChart({ signups }: { signups: AdminStats["signups"] }) {
  const most = Math.max(1, ...signups.map((s) => s.count));
  const total = signups.reduce((sum, s) => sum + s.count, 0);
  return (
    <>
      <div
        className="columns-chart"
        role="img"
        aria-label={`${number(total)} sign-ups in the last ${signups.length} days, at most ${number(most)} in a day`}
      >
        {signups.map(({ date, count }) => (
          <div key={date}>
            <i style={{ height: `${(count / most) * 100}%` }} />
            <span>
              {day(date)}: <strong>{number(count)}</strong>
            </span>
          </div>
        ))}
      </div>
      <div className="chart-ends">
        <small>{day(signups[0]!.date)}</small>
        <small>Busiest day: {number(Math.max(...signups.map((s) => s.count)))}</small>
        <small>Today (UTC)</small>
      </div>
    </>
  );
}
