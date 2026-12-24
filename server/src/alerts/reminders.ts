import type { Gw2Account } from "../generated/prisma/client.js";
import { readSnapshots, syncAccount, type Snapshots } from "../gw2/sync.js";
import { db } from "../lib/db.js";
import { nextDailyReset, nextWeeklyReset } from "../lib/time.js";
import { birthday } from "../views/birthdays.js";
import { dailyKinds, vaultProgress } from "../views/dailies.js";
import { alertOnce, type Topic } from "./alerts.js";
import { gonePhones } from "./phones.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const CHECK_EVERY = 5 * MINUTE;
/** Numbers older than this are read again before anyone is told they still have something to do. */
const FRESH = 15 * MINUTE;
/** How long before a reset to say what's left. */
export const DAILY_NOTICE = HOUR;
export const WEEKLY_NOTICE = 8 * HOUR;
const KEEP = 30 * DAY;

const accountsWanting = (topic: Topic, now: number) =>
  db.gw2Account.findMany({
    where: {
      keyInvalid: false,
      user: {
        suspendedAt: null,
        sessions: { some: { expiresAt: { gt: new Date(now) }, pushDevices: { some: { topics: { has: topic } } } } },
      },
    },
  });

const left = (snapshots: Snapshots, kind: "daily" | "weekly", now: number) => {
  const vault = vaultProgress(snapshots, kind, now);
  return vault && !vault.finished ? vault.needed - vault.done : 0;
};

async function remind(account: Gw2Account, kind: "daily" | "weekly", reset: number, now: number) {
  const tag = `${kind}-${reset}-${account.id}`;
  if (await db.sentAlert.findUnique({ where: { userId_tag: { userId: account.userId, tag } } })) return;
  if (!left(await readSnapshots(account.id, dailyKinds), kind, now)) return;
  if (!account.lastSyncedAt || account.lastSyncedAt.getTime() < now - FRESH) await syncAccount(account);
  const count = left(await readSnapshots(account.id, dailyKinds), kind, now);
  if (!count) return;
  const several = (await db.gw2Account.count({ where: { userId: account.userId } })) > 1;
  await alertOnce(account.userId, kind, {
    title: kind === "daily" ? "Your dailies reset soon" : "The week resets soon",
    body:
      `${count} Wizard's Vault ${count === 1 ? "objective" : "objectives"} left for the ` +
      `${kind} bonus${several ? ` on ${account.name}` : ""}.`,
    tag,
    url: kind === "daily" ? "/dailies" : "/weeklies",
    expires: reset,
  });
}

async function celebrate(account: Gw2Account, now: number) {
  const characters = (await readSnapshots(account.id, ["characters"])).get("characters") ?? [];
  for (const character of characters) {
    const { turns, at, gift } = birthday(character, now);
    // The next birthday is known, so the last one was a year before it.
    const last = at - 365 * DAY;
    const age = turns - 1;
    if (age < 1 || last < now - DAY) continue;
    await alertOnce(account.userId, "birthdays", {
      title: `${character.name} turns ${age} today`,
      body: `Log in with them to get the ${gift.name} in the mail.`,
      tag: `birthday-${account.id}-${character.name}-${age}`,
      url: "/birthdays",
      expires: last + 2 * DAY,
    });
  }
}

export async function checkReminders(now = Date.now()) {
  const jobs: [Topic, (account: Gw2Account) => Promise<void>][] = [["birthdays", (account) => celebrate(account, now)]];
  const [daily, weekly] = [nextDailyReset(now), nextWeeklyReset(now)];
  if (now >= daily - DAILY_NOTICE) jobs.push(["daily", (account) => remind(account, "daily", daily, now)]);
  if (now >= weekly - WEEKLY_NOTICE) jobs.push(["weekly", (account) => remind(account, "weekly", weekly, now)]);
  for (const [topic, job] of jobs) {
    for (const account of await accountsWanting(topic, now)) {
      await job(account).catch((err) => console.error(`Reminder failed for ${account.id}:`, err.message));
    }
  }
}

/** Forgets old alerts, and phones that no longer have the app. */
async function tidy() {
  await db.sentAlert.deleteMany({ where: { sentAt: { lt: new Date(Date.now() - KEEP) } } });
  const gone = await gonePhones();
  if (gone.length) await db.pushDevice.deleteMany({ where: { endpoint: { in: gone } } });
}

export function startReminderLoop(): () => void {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    for (const job of [checkReminders, tidy]) {
      await job().catch((err) => console.error("Reminders:", (err as Error).message));
    }
    busy = false;
  }, CHECK_EVERY);
  return () => clearInterval(timer);
}
