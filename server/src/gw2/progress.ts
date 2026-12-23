import { Prisma } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { lastDailyReset } from "../lib/time.js";
import { achievementPoints } from "../views/achievements.js";
import { findHoldings, holdingKinds } from "../views/items.js";
import type { Snapshots } from "./sync.js";
import type { SnapshotKind } from "./types.js";

/** Being away from the game for longer than this starts a new session. */
export const SESSION_BREAK = 30 * 60_000;

type Counts = Record<string, number>;

/** What an account has at one moment. Parts we couldn't read are missing. */
export interface Totals {
  played?: number;
  points?: number;
  masteryPoints?: number;
  wallet?: Counts;
  items?: Counts;
}
export interface Gains {
  points: number;
  masteryPoints: number;
  wallet: Counts;
  items: Counts;
}

function countChanges(before: Counts | undefined, after: Counts | undefined): Counts {
  if (!before || !after) return {};
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  return Object.fromEntries(
    [...ids].map((id) => [id, (after[id] ?? 0) - (before[id] ?? 0)]).filter(([, change]) => change !== 0),
  );
}

export function gainsBetween(before: Totals, after: Totals): Gains {
  const change = (key: "points" | "masteryPoints") =>
    before[key] === undefined || after[key] === undefined ? 0 : after[key] - before[key];
  return {
    points: change("points"),
    masteryPoints: change("masteryPoints"),
    wallet: countChanges(before.wallet, after.wallet),
    items: countChanges(before.items, after.items),
  };
}

const isEmpty = (gains: Gains) =>
  !gains.points && !gains.masteryPoints && !Object.keys(gains.wallet).length && !Object.keys(gains.items).length;

/** Saves today's numbers and works out whether the player has been playing. Only counts what this sync managed to fetch. */
export async function recordProgress(gw2AccountId: string, snapshots: Snapshots, syncStartedAt: number) {
  const fresh = (...kinds: SnapshotKind[]) => kinds.every((kind) => snapshots.fetchedAt(kind) >= syncStartedAt);
  const now = new Date();
  const account = fresh("account") ? snapshots.get("account") : undefined;
  const mastery = fresh("masteryPoints") ? snapshots.get("masteryPoints") : undefined;
  const wallet = fresh("wallet") ? snapshots.get("wallet") : undefined;

  const totals: Totals = {
    played: account?.age,
    points: fresh("account", "achievements") ? await completePoints(snapshots) : undefined,
    masteryPoints: mastery?.totals.reduce((sum, region) => sum + region.earned, 0),
    wallet: wallet && Object.fromEntries(wallet.map((entry) => [entry.id, entry.value])),
    // One missing bag would look like everything in it was lost.
    items: fresh(...holdingKinds)
      ? Object.fromEntries(
          [...findHoldings(snapshots)].map(([id, places]) => [id, [...places.values()].reduce((a, b) => a + b, 0)]),
        )
      : undefined,
  };

  await saveDay(gw2AccountId, now, totals, account?.wvw?.rank ?? account?.wvw_rank);
  if (totals.played !== undefined) await savePlay(gw2AccountId, now, totals);
}

/** Achievement points, or nothing if some achievements haven't loaded, because a dip in the chart would be wrong. */
async function completePoints(snapshots: Snapshots): Promise<number | undefined> {
  const points = await achievementPoints(snapshots);
  if (points === null) return undefined;
  const ids = snapshots.get("achievements")!.map((entry) => String(entry.id));
  const loaded = await db.gameData.count({ where: { kind: "achievements", id: { in: ids } } });
  return loaded === new Set(ids).size ? points : undefined;
}

async function saveDay(gw2AccountId: string, now: Date, totals: Totals, wvwRank: number | undefined) {
  const { points, masteryPoints, played: playedSeconds, wallet } = totals;
  const values = { points, masteryPoints, playedSeconds, wvwRank, wallet };
  if (Object.values(values).every((value) => value === undefined)) return;
  const day = new Date(lastDailyReset(now.getTime()));
  await db.progressDay.upsert({
    where: { gw2AccountId_day: { gw2AccountId, day } },
    create: { gw2AccountId, day, ...values },
    update: values,
  });
}

async function savePlay(gw2AccountId: string, now: Date, seen: Totals) {
  const reading = await db.reading.findUnique({ where: { gw2AccountId } });
  const asJson = (value: Totals | Gains) => value as unknown as Prisma.InputJsonObject;
  const saveReading = (totals: Totals) =>
    db.reading.upsert({
      where: { gw2AccountId },
      create: { gw2AccountId, takenAt: now, totals: asJson(totals) },
      update: { takenAt: now, totals: asJson(totals) },
    });
  if (!reading) return void (await saveReading(seen));

  const last = reading.totals as unknown as Totals;
  const known = Object.fromEntries(Object.entries(seen).filter(([, value]) => value !== undefined)) as Totals;
  const current: Totals = { ...last, ...known };
  const played = Math.max(0, seen.played! - last.played!);
  const session = await db.playSession.findFirst({ where: { gw2AccountId }, orderBy: { endedAt: "desc" } });
  // Time since the last session that wasn't spent playing.
  const away = session ? now.getTime() - session.endedAt.getTime() - played * 1000 : Infinity;

  if (session?.before && away <= SESSION_BREAK && (played || !isEmpty(gainsBetween(last, current)))) {
    await db.$transaction([
      db.playSession.update({
        where: { id: session.id },
        data: {
          // The API can report loot a few minutes after the player has logged out.
          endedAt: played ? now : undefined,
          playedSeconds: { increment: played },
          gains: asJson(gainsBetween(session.before as unknown as Totals, current)),
        },
      }),
      saveReading(current),
    ]);
  } else if (played) {
    await db.$transaction([
      db.playSession.updateMany({ where: { gw2AccountId }, data: { before: Prisma.DbNull } }),
      db.playSession.create({
        data: {
          gw2AccountId,
          startedAt: reading.takenAt,
          endedAt: now,
          playedSeconds: played,
          gains: asJson(gainsBetween(last, current)),
          before: asJson(last),
        },
      }),
      saveReading(current),
    ]);
  } else {
    // Nobody played. Keep the old totals, so a stray change still counts towards the next session.
    await saveReading({ ...current, ...last });
  }
}
