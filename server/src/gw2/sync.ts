import type { Gw2Account } from "../generated/prisma/client.js";
import { Prisma } from "../generated/prisma/client.js";
import { decrypt } from "../lib/crypto.js";
import { db } from "../lib/db.js";
import { lastDailyReset, nextDailyReset } from "../lib/time.js";
import { Gw2Error, gw2Get } from "./client.js";
import { recordProgress } from "./progress.js";
import type { SnapshotKind, SnapshotTypes, TokenInfo } from "./types.js";

export const SYNC_EVERY = 5 * 60_000;
// The API sometimes calls a good key invalid, so rejected keys get another try now and then.
const RETRY_INVALID_EVERY = 60 * 60_000;
const ACTIVE_WINDOW = 30 * 60_000;
// Players who aren't around still get one sync a day for their progress charts, until they've been gone this long.
const DAILY_WINDOW = 90 * 86_400_000;
const RETRY_DAILY_EVERY = 60 * 60_000;
// They get a second one shortly before the reset, so the day's numbers are as complete as they can be.
const BEFORE_RESET = 30 * 60_000;

const sources: Record<SnapshotKind, { path: string; needs: string[]; params?: Record<string, string> }> = {
  account: { path: "/v2/account", needs: [] },
  characters: { path: "/v2/characters", needs: ["characters"], params: { ids: "all" } },
  bank: { path: "/v2/account/bank", needs: ["inventories"] },
  sharedInventory: { path: "/v2/account/inventory", needs: ["inventories"] },
  materials: { path: "/v2/account/materials", needs: ["inventories"] },
  wallet: { path: "/v2/account/wallet", needs: ["wallet"] },
  achievements: { path: "/v2/account/achievements", needs: ["progression"] },
  masteryPoints: { path: "/v2/account/mastery/points", needs: ["progression"] },
  vaultDaily: { path: "/v2/account/wizardsvault/daily", needs: [] },
  vaultWeekly: { path: "/v2/account/wizardsvault/weekly", needs: [] },
  vaultSpecial: { path: "/v2/account/wizardsvault/special", needs: [] },
  mapChests: { path: "/v2/account/mapchests", needs: ["progression"] },
  worldBosses: { path: "/v2/account/worldbosses", needs: ["progression"] },
  dailyCrafting: { path: "/v2/account/dailycrafting", needs: ["progression"] },
  dungeons: { path: "/v2/account/dungeons", needs: ["progression"] },
  raids: { path: "/v2/account/raids", needs: ["progression"] },
};

const running = new Map<string, Promise<void>>();

/** Refreshes everything we store for one GW2 account. Calls made during a sync join it. */
export function syncAccount(account: Gw2Account): Promise<void> {
  const existing = running.get(account.id);
  if (existing) return existing;
  const job = run(account).finally(() => running.delete(account.id));
  running.set(account.id, job);
  return job;
}

export const isSyncing = (accountId: string) => running.has(accountId);

async function run(account: Gw2Account) {
  const startedAt = Date.now();
  const key = decrypt(account.encryptedKey, account.userId);

  let permissions = account.permissions;
  let keyInvalid = false;
  try {
    permissions = (await gw2Get<TokenInfo>("/v2/tokeninfo", { key })).permissions;
  } catch (err) {
    if (!(err instanceof Gw2Error)) throw err;
    keyInvalid = err.isBadKey;
  }

  if (!keyInvalid) {
    const kinds = Object.keys(sources) as SnapshotKind[];
    await Promise.all(kinds.map((kind) => syncKind(account.id, kind, key, permissions)));
    await recordProgress(account.id, await readSnapshots(account.id, kinds), startedAt).catch((err) =>
      console.error(`Couldn't record progress for ${account.id}:`, err.message),
    );
  }
  // updateMany, because the player may have disconnected the account meanwhile.
  await db.gw2Account.updateMany({
    where: { id: account.id },
    data: { lastSyncedAt: new Date(), permissions, keyInvalid },
  });
}

async function syncKind(gw2AccountId: string, kind: SnapshotKind, key: string, permissions: string[]) {
  const { path, needs, params } = sources[kind];
  const missing = needs.filter((permission) => !permissions.includes(permission));
  let update: { data: Prisma.InputJsonValue; fetchedAt: Date; error: null } | { error: string };
  if (missing.length) {
    update = { error: `permission:${missing.join()}` };
  } else {
    try {
      const data = await gw2Get<Prisma.InputJsonValue>(path, { key, params });
      update = { data, fetchedAt: new Date(), error: null };
    } catch (err) {
      // Keep the last good copy and note why it's getting old.
      update = { error: err instanceof Gw2Error ? err.message : "Sync failed." };
    }
  }
  try {
    await db.snapshot.upsert({
      where: { gw2AccountId_kind: { gw2AccountId, kind } },
      create: { gw2AccountId, kind, ...update },
      update,
    });
  } catch (err) {
    const disconnected = err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003";
    if (!disconnected) throw err;
  }
}

export interface Snapshots {
  get<K extends SnapshotKind>(kind: K): SnapshotTypes[K] | undefined;
  fetchedAt(kind: SnapshotKind): number;
  error(kind: SnapshotKind): string | null;
}

export async function readSnapshots(gw2AccountId: string, kinds: SnapshotKind[]): Promise<Snapshots> {
  const rows = await db.snapshot.findMany({ where: { gw2AccountId, kind: { in: kinds } } });
  const byKind = new Map(rows.map((row) => [row.kind, row]));
  return {
    get: <K extends SnapshotKind>(kind: K) => (byKind.get(kind)?.data ?? undefined) as SnapshotTypes[K] | undefined,
    fetchedAt: (kind) => byKind.get(kind)?.fetchedAt?.getTime() ?? 0,
    error: (kind) => byKind.get(kind)?.error ?? null,
  };
}

const BATCH = 20;

/** Accounts whose owners are using the site, then any that still need today's numbers for the charts. */
export async function dueAccounts(now = Date.now()): Promise<Gw2Account[]> {
  const before = (ms: number) => ({ lt: new Date(now - ms) });
  const lastCall = nextDailyReset(now) - BEFORE_RESET;
  const active = await db.gw2Account.findMany({
    where: {
      user: { lastSeenAt: { gt: new Date(now - ACTIVE_WINDOW) } },
      OR: [
        { lastSyncedAt: null },
        { keyInvalid: false, lastSyncedAt: before(SYNC_EVERY) },
        { keyInvalid: true, lastSyncedAt: before(RETRY_INVALID_EVERY) },
      ],
    },
    orderBy: { lastSyncedAt: { sort: "asc", nulls: "first" } },
    take: BATCH,
  });
  if (active.length === BATCH) return active;
  const daily = await db.gw2Account.findMany({
    where: {
      id: { notIn: active.map((account) => account.id) },
      user: { lastSeenAt: { gt: new Date(now - DAILY_WINDOW) } },
      OR: [
        { lastSyncedAt: null },
        { days: { none: { day: new Date(lastDailyReset(now)) } }, lastSyncedAt: before(RETRY_DAILY_EVERY) },
        ...(now >= lastCall ? [{ lastSyncedAt: { lt: new Date(lastCall) } }] : []),
      ],
    },
    orderBy: { lastSyncedAt: { sort: "asc", nulls: "first" } },
    take: BATCH - active.length,
  });
  return [...active, ...daily];
}

/** Keeps accounts fresh. Runs once right away, so a server that was off catches up when it starts. */
export function startSyncLoop(): () => void {
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      const due = await dueAccounts();
      for (const account of due) {
        await syncAccount(account).catch((err) => console.error(`Sync failed for ${account.id}:`, err.message));
      }
    } catch (err) {
      console.error("Sync loop:", (err as Error).message);
    } finally {
      busy = false;
    }
  };
  const timer = setInterval(tick, 30_000);
  void tick();
  return () => clearInterval(timer);
}
