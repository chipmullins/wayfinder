import { useEffect, useRef, useState } from "react";
import { serverNow, trackEvent, useEvents, useMe } from "../lib/api";
import { clock, countdown } from "../lib/format";
import { dueReminders, type Occurrence } from "../lib/timer";
import { releaseClass } from "../lib/release";
import type { GameEvent } from "../lib/types";

const Star = ({ filled }: { filled: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
  </svg>
);

export const StarButton = ({ on, name, onToggle }: { on: boolean; name: string; onToggle(): void }) => (
  <button className="star" aria-pressed={on} aria-label={`Track ${name}`} title={on ? "Stop tracking" : "Track"} onClick={onToggle}><Star filled={on} /></button>
);

export function TrackEvent({ event }: { event: GameEvent }) {
  const me = useMe();
  const schedule = useEvents();
  if (!me.data?.user) return null;
  const on = schedule.data?.tracked.includes(event.id) ?? false;
  return <StarButton on={on} name={event.name} onToggle={() => void trackEvent(event.id, !on).catch(() => {})} />;
}

export function CopyWaypoint({ event }: { event: GameEvent }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state !== "copied") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  if (!event.waypoint) return null;
  if (state === "failed") return <code>{event.waypoint}</code>;
  return (
    <button
      className="button small"
      title="Paste it in game chat, then click the link to see it on your map"
      onClick={() => navigator.clipboard.writeText(event.waypoint!).then(() => setState("copied"), () => setState("failed"))}
    >
      {state === "copied" ? "Copied" : "Copy waypoint"}
    </button>
  );
}

export function EventRow({ run, now, done, onOpen, open }: { run: Occurrence; now: number; done?: boolean; onOpen?(): void; open?: boolean }) {
  const { event, start, end } = run;
  const active = start <= now;
  const name = <><strong>{event.name}</strong><small>{event.map}{done && <span className="done-tag">Done today</span>}</small></>;
  return (
    <div className={`event-row ${releaseClass(event.group)} ${active ? "active" : ""} ${done ? "done" : ""}`}>
      <span className="event-time">
        <b>{active ? countdown(end - now) : countdown(start - now)}</b>
        <small>{active ? "left" : clock(start)}</small>
      </span>
      {onOpen ? <button className="event-name" aria-expanded={open} onClick={onOpen}>{name}</button> : <span className="event-name">{name}</span>}
      <CopyWaypoint event={event} />
      <TrackEvent event={event} />
    </div>
  );
}

const LEAD_KEY = "wayfinder.reminder";
export const readLead = () => Number(localStorage.getItem(LEAD_KEY) ?? 0);

export function ReminderSetting() {
  const [lead, setLead] = useState(readLead);
  const blocked = lead > 0 && "Notification" in window && Notification.permission === "denied";
  const change = (minutes: number) => {
    localStorage.setItem(LEAD_KEY, String(minutes));
    setLead(minutes);
    if (minutes && "Notification" in window && Notification.permission === "default") {
      void Notification.requestPermission().then(() => setLead(readLead()));
    }
  };
  return (
    <div className="reminder">
      <label>
        Remind me about tracked events{" "}
        <select value={lead} onChange={(e) => change(Number(e.target.value))}>
          <option value={0}>Never</option>
          {[5, 10, 15].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes before</option>)}
        </select>
      </label>
      {lead > 0 && <small>{blocked ? "Your browser blocks notifications from this site, so reminders only show on this page." : "Works while Wayfinder is open in a tab."}</small>}
    </div>
  );
}

/** Sits in the page shell so reminders arrive on every page. */
export function Reminders() {
  const { data } = useEvents();
  const [shown, setShown] = useState<Occurrence[]>([]);
  const checkedUntil = useRef(serverNow());

  useEffect(() => {
    if (!data) return;
    const tracked = data.events.filter((event) => data.tracked.includes(event.id));
    const timer = setInterval(() => {
      const now = serverNow();
      const lead = readLead();
      // After the computer wakes up, skip what was missed long ago.
      const since = Math.max(checkedUntil.current, now - 120_000);
      checkedUntil.current = now;
      setShown((old) => old.some((run) => run.end < now) ? old.filter((run) => run.end >= now) : old);
      if (!lead) return;
      const due = dueReminders(tracked, since, now, lead);
      if (!due.length) return;
      setShown((old) => [...old, ...due]);
      if ("Notification" in window && Notification.permission === "granted") {
        for (const { event, start } of due) {
          try {
            new Notification(event.name, { body: `${event.map}, starts at ${clock(start)}`, tag: `${event.id}-${start}` });
          } catch {
            // Phones only allow notifications from service workers. The on-page reminder still shows.
          }
        }
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [data]);

  return (
    <div className="toasts" role="status">
      {shown.map((run) => (
        <div key={`${run.event.id}-${run.start}`} className="toast">
          <span><strong>{run.event.name}</strong><small>{run.event.map}, starts at {clock(run.start)}</small></span>
          <CopyWaypoint event={run.event} />
          <button className="link" onClick={() => setShown((old) => old.filter((other) => other !== run))}>Dismiss</button>
        </div>
      ))}
    </div>
  );
}
