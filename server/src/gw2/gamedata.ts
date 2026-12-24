import { Prisma } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { Gw2Error, gw2Get } from "./client.js";
import type * as Gw2 from "./types.js";

interface Kinds {
  items: Gw2.Item;
  currencies: Gw2.Currency;
  achievements: Gw2.Achievement;
  "achievements/categories": Gw2.AchievementCategory;
  "achievements/groups": Gw2.AchievementGroup;
  materials: Gw2.MaterialCategory;
  specializations: Gw2.Specialization;
  skills: Gw2.Skill;
  traits: Gw2.Trait;
  professions: Gw2.Profession;
  itemstats: Gw2.ItemStat;
  skins: Gw2.Skin;
  minis: Gw2.Mini;
  recipes: Gw2.Recipe;
  "commerce/prices": Gw2.Price;
  raids: Gw2.Raid;
  dungeons: Gw2.Dungeon;
  files: Gw2.GameFile;
  maps: Gw2.MapInfo;
}
export type GameDataKind = keyof Kinds;

const DAY = 86_400_000;
const BATCH = 200; // most ids the API takes in one call

const maxAge = (kind: GameDataKind, exists: boolean) => {
  if (kind !== "commerce/prices") return 14 * DAY;
  // Most items without a price can't be traded at all, so there's no rush to ask again.
  return exists ? 5 * 60_000 : DAY;
};

const pending = new Map<string, Promise<unknown>>();

/** Shares one request between callers asking for the same thing at the same time. */
function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;
  const started = run().finally(() => pending.delete(key));
  pending.set(key, started);
  return started;
}

async function save(kind: string, entries: { id: string; data: unknown }[]) {
  if (!entries.length) return;
  const rows = entries.map(
    (e) => Prisma.sql`(${kind}, ${e.id}, ${e.data === null ? null : JSON.stringify(e.data)}::jsonb, now())`,
  );
  await db.$executeRaw`
    INSERT INTO "GameData" ("kind", "id", "data", "fetchedAt") VALUES ${Prisma.join(rows)}
    ON CONFLICT ("kind", "id") DO UPDATE SET "data" = EXCLUDED."data", "fetchedAt" = EXCLUDED."fetchedAt"`;
}

async function fetchBatch(kind: GameDataKind, ids: string[]) {
  const found = await gw2Get<{ id: number | string }[]>(`/v2/${kind}`, { params: { ids: ids.join(",") } }).catch(
    (err) => {
      // 404 means none of these ids exist.
      if (err instanceof Gw2Error && err.status === 404) return [];
      throw err;
    },
  );
  const byId = new Map(found.map((entry) => [String(entry.id), entry]));
  const entries = ids.map((id) => ({ id, data: byId.get(id) ?? null }));
  await save(kind, entries);
  return entries;
}

/** Looks ids up in our own database first and only asks the API for what's missing or out of date. */
export async function lookup<K extends GameDataKind>(
  kind: K,
  wanted: Iterable<number | string>,
): Promise<Map<string, Kinds[K]>> {
  const ids = [...new Set([...wanted].map(String))].sort();
  const result = new Map<string, Kinds[K]>();
  if (!ids.length) return result;

  const fresh = new Set<string>();
  for (const row of await db.gameData.findMany({ where: { kind, id: { in: ids } } })) {
    if (row.data) result.set(row.id, row.data as unknown as Kinds[K]);
    if (Date.now() - row.fetchedAt.getTime() < maxAge(kind, Boolean(row.data))) fresh.add(row.id);
  }

  const needed = ids.filter((id) => !fresh.has(id));
  const batches: string[][] = [];
  for (let i = 0; i < needed.length; i += BATCH) batches.push(needed.slice(i, i + BATCH));
  await Promise.all(
    batches.map(async (batch) => {
      try {
        for (const { id, data } of await once(`${kind}:${batch.join()}`, () => fetchBatch(kind, batch))) {
          if (data) result.set(id, data as Kinds[K]);
        }
      } catch (err) {
        // An API outage shouldn't take the page down. Whatever we have cached still shows.
        console.warn(`Couldn't refresh ${kind}: ${(err as Error).message}`);
      }
    }),
  );
  return result;
}

export async function listIds(kind: string): Promise<string[]> {
  const row = await db.gameData.findUnique({ where: { kind_id: { kind: "ids", id: kind } } });
  if (row?.data && Date.now() - row.fetchedAt.getTime() < DAY) return row.data as string[];
  try {
    return await once(`ids:${kind}`, async () => {
      const ids = (await gw2Get<(string | number)[]>(`/v2/${kind}`)).map(String);
      await save("ids", [{ id: kind, data: ids }]);
      return ids;
    });
  } catch (err) {
    console.warn(`Couldn't list ${kind}: ${(err as Error).message}`);
    return (row?.data as string[] | undefined) ?? [];
  }
}

export async function lookupAll<K extends GameDataKind>(kind: K): Promise<Kinds[K][]> {
  return [...(await lookup(kind, await listIds(kind))).values()];
}

/** Keeps something we worked out ourselves. If it can't be rebuilt, the old copy still shows. */
export async function remember<T>(id: string, build: () => Promise<T>): Promise<T> {
  const row = await db.gameData.findUnique({ where: { kind_id: { kind: "built", id } } });
  if (row?.data && Date.now() - row.fetchedAt.getTime() < 14 * DAY) return row.data as T;
  try {
    return await once(`built:${id}`, async () => {
      const data = await build();
      await save("built", [{ id, data }]);
      return data;
    });
  } catch (err) {
    if (!row?.data) throw err;
    console.warn(`Couldn't rebuild ${id}: ${(err as Error).message}`);
    return row.data as T;
  }
}

/** Fetches the big shared lists up front, so the first player to sign in doesn't wait for them. */
export async function warmUp() {
  for (const kind of ["currencies", "achievements/groups", "achievements/categories", "achievements"] as const)
    await lookupAll(kind);
}

export async function guild(id: string): Promise<Gw2.Guild | null> {
  const row = await db.gameData.findUnique({ where: { kind_id: { kind: "guild", id } } });
  if (row && Date.now() - row.fetchedAt.getTime() < DAY) return row.data as Gw2.Guild | null;
  try {
    const { name, tag } = await gw2Get<Gw2.Guild>(`/v2/guild/${encodeURIComponent(id)}`);
    await save("guild", [{ id, data: { id, name, tag } }]);
    return { id, name, tag };
  } catch {
    return (row?.data as Gw2.Guild | null | undefined) ?? null;
  }
}
