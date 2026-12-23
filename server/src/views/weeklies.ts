import { listIds, lookupAll } from "../gw2/gamedata.js";
import type { Snapshots } from "../gw2/sync.js";
import type { SnapshotKind } from "../gw2/types.js";
import { db } from "../lib/db.js";
import { lastDailyReset, lastWeeklyReset, nextWeeklyReset } from "../lib/time.js";
import { readable, vaultView } from "./dailies.js";

export const weeklyKinds: SnapshotKind[] = ["account", "raids", "vaultWeekly"];

const DAY = 86_400_000;

// The API's ids for dungeon paths, by the names players know them by.
const PATHS: Record<string, string> = {
  hodgins: "Hodgins",
  detha: "Detha",
  tzark: "Tzark",
  asura: "Asura",
  seraph: "Seraph",
  butler: "Butler",
  leurent: "Up (Leurent)",
  vevina: "Forward (Vevina)",
  aetherpath: "Aetherpath",
  fergg: "Fergg",
  rasalov: "Rasolov",
  koptev: "Koptev",
  ferrah: "Ferrah",
  magg: "Magg",
  rhiannon: "Rhiannon",
  butcher: "Butcher",
  plunderer: "Plunderer",
  zealot: "Zealot",
  submarine: "Submarine",
  teleporter: "Teleporter",
  front_door: "Front Door",
  jotun: "Jotun",
  mursaat: "Mursaat",
  forgotten: "Forgotten",
  seer: "Seer",
};
const DUNGEONS: Record<string, string> = {
  caudecus_manor: "Caudecus's Manor",
  sorrows_embrace: "Sorrow's Embrace",
  ruined_city_of_arah: "The Ruined City of Arah",
};

/** This week's days from Monday to Sunday, in UTC because dungeons reset at 00:00 UTC. */
export function weekDays(now = Date.now()): number[] {
  const today = lastDailyReset(now);
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  return Array.from({ length: 7 }, (_, i) => monday + i * DAY);
}

/** Everything of a kind, in the order the API lists it (oldest raid first). */
async function inOrder<K extends "raids" | "dungeons">(kind: K) {
  const ids = await listIds(kind);
  return (await lookupAll(kind)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
}

export async function weeklies(gw2AccountId: string, snapshots: Snapshots) {
  const reset = lastWeeklyReset();
  const lastPlayed = Date.parse(snapshots.get("account")?.last_modified ?? "") || Infinity;
  const isCurrent = (kind: SnapshotKind) => snapshots.fetchedAt(kind) >= reset && lastPlayed >= reset;
  const wins = snapshots.get("raids");
  const cleared = new Set(isCurrent("raids") ? wins : []);
  const days = weekDays();

  const [raids, dungeons, saved] = await Promise.all([
    inOrder("raids"),
    inOrder("dungeons"),
    db.dungeonDay.findMany({ where: { gw2AccountId, day: { gte: new Date(days[0]!), lte: new Date(days[6]!) } } }),
  ]);
  const byDay = new Map(saved.map((row) => [row.day.getTime(), new Set(row.paths)]));
  const today = lastDailyReset();

  return {
    resets: { weekly: nextWeeklyReset() },
    vault: vaultView(snapshots.get("vaultWeekly"), isCurrent("vaultWeekly")),
    // Null means the key can't read raids, which isn't the same as no clears.
    raids: wins
      ? raids
          .flatMap((raid) => raid.wings)
          .map((wing) => ({
            id: wing.id,
            name: readable(wing.id),
            encounters: wing.events.map((event) => ({
              id: event.id,
              name: readable(event.id),
              done: cleared.has(event.id),
            })),
          }))
      : null,
    dungeons: {
      days: days.map((day) => ({ day, today: day === today, known: byDay.has(day) })),
      list: dungeons.map((dungeon) => ({
        id: dungeon.id,
        name: DUNGEONS[dungeon.id] ?? readable(dungeon.id),
        paths: dungeon.paths.map((path) => ({
          id: path.id,
          name: path.type === "Story" ? "Story" : (PATHS[path.id] ?? readable(path.id)),
          done: days.map((day) => byDay.get(day)?.has(path.id) ?? false),
        })),
      })),
    },
  };
}
