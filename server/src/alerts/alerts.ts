import { events, type GameEvent } from "../events/schedule.js";
import { db } from "../lib/db.js";
import { lastDailyReset } from "../lib/time.js";
import { push, type Alert, type Device } from "./push.js";

const MINUTE = 60_000;
const DAY = 86_400_000;
const CHECK_EVERY = 10_000;
// After a pause, such as a restart, alerts older than this are skipped.
const CATCH_UP = 2 * MINUTE;

export const LEADS = [5, 10, 15] as const;
/** What a device can ask for besides starred events: finished trades, watched prices, reminders and news about Mistlog. */
export const TOPICS = ["trades", "prices", "daily", "weekly", "birthdays", "news"] as const;
export type Topic = (typeof TOPICS)[number];

export function startsBetween(list: GameEvent[], after: number, until: number) {
  const found: { event: GameEvent; start: number }[] = [];
  for (let day = lastDailyReset(after); day <= until; day += DAY) {
    for (const event of list) {
      for (const minute of event.starts) {
        const start = day + minute * MINUTE;
        if (start > after && start <= until) found.push({ event, start });
      }
    }
  }
  return found;
}

export const alertFor = (event: GameEvent, start: number, lead: number): Alert => ({
  title: event.name,
  body: `Starts in ${lead} minutes. ${event.map}`,
  // The same tag as the reminder on the page, so nobody sees it twice.
  tag: `${event.id}-${start}`,
  url: "/events",
  expires: start + event.minutes * MINUTE,
  waypoint: event.waypoint,
});

export async function sendTo(device: Device, alert: Alert) {
  try {
    if (!(await push(device, alert))) await db.pushDevice.deleteMany({ where: { endpoint: device.endpoint } });
  } catch (err) {
    console.warn("Couldn't send an alert:", (err as Error).message);
  }
}

const record = (userId: string, topic: Topic | "events", { tag, title, body, url, waypoint }: Alert) => ({
  userId,
  tag,
  topic,
  title,
  body,
  url,
  waypoint,
});

/** Sends an alert everywhere this player asked for the topic, and adds it to their list. */
export async function alertUser(userId: string, topic: Topic, alert: Alert) {
  const entry = record(userId, topic, alert);
  await db.sentAlert.upsert({
    where: { userId_tag: { userId, tag: alert.tag } },
    create: entry,
    update: { ...entry, sentAt: new Date(), readAt: null },
  });
  await sendToAll(userId, topic, alert);
}

/** Like alertUser, but does nothing if the player already got an alert with this tag. */
export async function alertOnce(userId: string, topic: Topic, alert: Alert) {
  const { count } = await db.sentAlert.createMany({ data: record(userId, topic, alert), skipDuplicates: true });
  if (count) await sendToAll(userId, topic, alert);
}

/** Sends an alert to every device that wants the topic, and returns how many that is without waiting for them. */
export async function alertEveryone(topic: Topic, alert: Alert): Promise<number> {
  const devices = await db.pushDevice.findMany({
    where: { topics: { has: topic }, session: { expiresAt: { gt: new Date() }, user: { suspendedAt: null } } },
    include: { session: { select: { userId: true } } },
  });
  const userIds = [...new Set(devices.map((device) => device.session.userId))];
  await db.sentAlert.createMany({ data: userIds.map((id) => record(id, topic, alert)), skipDuplicates: true });
  // A few at a time, so a big list doesn't open hundreds of connections at once.
  const queue = devices.values();
  const send = async () => {
    for (const device of queue) await sendTo(device, alert);
  };
  void Promise.all(Array.from({ length: 20 }, send));
  return devices.length;
}

async function sendToAll(userId: string, topic: Topic, alert: Alert) {
  const devices = await db.pushDevice.findMany({
    where: { topics: { has: topic }, session: { userId, expiresAt: { gt: new Date() } } },
  });
  await Promise.all(devices.map((device) => sendTo(device, alert)));
}

/** Alerts everyone who starred an event whose alert time falls in (since, now]. */
export async function sendDue(since: number, now: number) {
  for (const lead of LEADS) {
    const due = startsBetween(events, since + lead * MINUTE, now + lead * MINUTE);
    if (!due.length) continue;
    const devices = await db.pushDevice.findMany({
      where: {
        leadMinutes: lead,
        session: {
          expiresAt: { gt: new Date(now) },
          user: { trackedEvents: { some: { eventId: { in: due.map((run) => run.event.id) } } } },
        },
      },
      include: { session: { select: { userId: true, user: { select: { trackedEvents: true } } } } },
    });
    const alerts = devices.flatMap((device) => {
      const starred = new Set(device.session.user.trackedEvents.map((row) => row.eventId));
      return due
        .filter((run) => starred.has(run.event.id))
        .map((run) => ({ device, alert: alertFor(run.event, run.start, lead) }));
    });
    await db.sentAlert.createMany({
      data: alerts.map(({ device, alert }) => record(device.session.userId, "events", alert)),
      skipDuplicates: true,
    });
    await Promise.all(alerts.map(({ device, alert }) => sendTo(device, alert)));
  }
}

export function startAlertLoop(): () => void {
  let checked = Date.now();
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    const now = Date.now();
    try {
      await sendDue(Math.max(checked, now - CATCH_UP), now);
      checked = now;
    } catch (err) {
      console.error("Alert loop:", (err as Error).message);
    } finally {
      busy = false;
    }
  }, CHECK_EVERY);
  return () => clearInterval(timer);
}
