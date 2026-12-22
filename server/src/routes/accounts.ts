import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { requireUser } from "../auth/sessions.js";
import { Prisma, type Gw2Account } from "../generated/prisma/client.js";
import { Gw2Error, gw2Get } from "../gw2/client.js";
import { lookup, lookupAll } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import { tradingPostPrices } from "../gw2/prices.js";
import { isSyncing, readSnapshots, syncAccount } from "../gw2/sync.js";
import type { Account, SnapshotKind, TokenInfo } from "../gw2/types.js";
import { encrypt } from "../lib/crypto.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import * as achievements from "../views/achievements.js";
import { characterDetail, characterList } from "../views/characters.js";
import { dailies, dailyKinds } from "../views/dailies.js";
import { findHoldings, holdingKinds, itemView, stackViews } from "../views/items.js";
import { currencyHistory, playSession, playSessions, progress } from "../views/progress.js";
import { tradingPost, tradingPostKinds } from "../views/tradingpost.js";
import { accountValue, valueKinds } from "../views/value.js";
import { wallet } from "../views/wallet.js";
import { weeklies, weeklyKinds } from "../views/weeklies.js";

const MAX_ACCOUNTS = 10;
const SYNC_COOLDOWN = 60_000;

const apiKey = z
  .string()
  .trim()
  .regex(/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{20}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/i, "That doesn't look like a GW2 API key.");

const id = z.coerce.number().int().positive().max(2_147_483_647);

const summary = (account: Gw2Account) => ({
  id: account.id,
  name: account.name,
  permissions: account.permissions,
  keyInvalid: account.keyInvalid,
  lastSyncedAt: account.lastSyncedAt,
  syncing: isSyncing(account.id),
});

async function ownAccount(req: Request): Promise<Gw2Account> {
  const accountId = z.uuid().safeParse(req.params.accountId);
  const account = accountId.success
    ? await db.gw2Account.findFirst({ where: { id: accountId.data, userId: req.user!.id } })
    : null;
  if (!account) throw new HttpError(404, "Account not found.");
  return account;
}

async function snapshotsFor(req: Request, kinds: SnapshotKind[]) {
  return readSnapshots((await ownAccount(req)).id, kinds);
}

async function trackedBy(userId: string): Promise<Set<number>> {
  const rows = await db.trackedAchievement.findMany({ where: { userId } });
  return new Set(rows.map((row) => row.achievementId));
}

/** Why a section is empty, in words a player can act on. */
function problem(error: string | null): string | null {
  if (!error) return null;
  const permission = error.match(/^permission:(.*)/)?.[1];
  return permission ? `Your API key is missing the "${permission}" permission.` : `Showing older data. The GW2 API said: ${error}`;
}

export const accounts = Router();
accounts.use(requireUser);

accounts.get("/", async (req, res) => {
  const rows = await db.gw2Account.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "asc" } });
  res.json({ accounts: rows.map(summary) });
});

const connectLimit = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  keyGenerator: (req) => req.user!.id,
  message: { error: "Too many attempts. Try again in a few minutes." },
});

accounts.post("/", connectLimit, async (req, res) => {
  const { key } = z.object({ key: apiKey }).parse(req.body);
  const userId = req.user!.id;

  let token: TokenInfo;
  let account: Account;
  try {
    [token, account] = await Promise.all([
      gw2Get<TokenInfo>("/v2/tokeninfo", { key }),
      gw2Get<Account>("/v2/account", { key }),
    ]);
  } catch (err) {
    if (err instanceof Gw2Error) {
      throw err.isBadKey
        ? new HttpError(400, "The GW2 API didn't accept that key. New keys can take a few minutes to start working.")
        : new HttpError(502, "The GW2 API isn't answering right now. Try again in a few minutes.");
    }
    throw err;
  }

  const owner = { userId_gw2Id: { userId, gw2Id: account.id } };
  const isNew = !(await db.gw2Account.findUnique({ where: owner }));
  if (isNew && (await db.gw2Account.count({ where: { userId } })) >= MAX_ACCOUNTS) {
    throw new HttpError(400, `You can connect up to ${MAX_ACCOUNTS} accounts.`);
  }
  const details = {
    name: account.name,
    encryptedKey: encrypt(key, userId),
    permissions: token.permissions,
    keyInvalid: false,
  };
  const saved = await db.gw2Account.upsert({
    where: owner,
    create: { userId, gw2Id: account.id, ...details },
    update: details,
  });
  await syncAccount(saved);
  const synced = await db.gw2Account.findUniqueOrThrow({ where: { id: saved.id } });
  res.status(isNew ? 201 : 200).json({ account: summary(synced) });
});

accounts.delete("/:accountId", async (req, res) => {
  const account = await ownAccount(req);
  await db.gw2Account.deleteMany({ where: { id: account.id } });
  res.json({ ok: true });
});

accounts.post("/:accountId/sync", async (req, res) => {
  const account = await ownAccount(req);
  const age = Date.now() - (account.lastSyncedAt?.getTime() ?? 0);
  if (age >= SYNC_COOLDOWN || isSyncing(account.id)) await syncAccount(account);
  const updated = await db.gw2Account.findUnique({ where: { id: account.id } });
  if (!updated) throw new HttpError(404, "Account not found.");
  res.json({ account: summary(updated) });
});

accounts.get("/:accountId/overview", async (req, res) => {
  const snapshots = await snapshotsFor(req, [
    ...dailyKinds, "achievements", "masteryPoints", "characters", "wallet",
  ]);
  const account = snapshots.get("account");
  const tracked = await trackedBy(req.user!.id);
  const [points, near, checklist, currencies, characters] = await Promise.all([
    achievements.achievementPoints(snapshots),
    achievements.almostDone(snapshots, tracked, 5),
    dailies(snapshots),
    wallet(snapshots),
    characterList(snapshots.get("characters") ?? []),
  ]);
  const mastery = snapshots.get("masteryPoints");
  res.json({
    problem: problem(snapshots.error("account")),
    stats: {
      achievementPoints: points,
      masteryPoints: mastery ? mastery.totals.reduce((sum, region) => sum + region.earned, 0) : null,
      fractalLevel: account?.fractal_level ?? null,
      wvwRank: account?.wvw?.rank ?? account?.wvw_rank ?? null,
      age: account?.age ?? null,
      created: account?.created ?? null,
    },
    dailies: checklist,
    near,
    wallet: currencies?.slice(0, 8) ?? null,
    characters,
  });
});

accounts.get("/:accountId/characters", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["characters"]);
  res.json({
    problem: problem(snapshots.error("characters")),
    characters: await characterList(snapshots.get("characters") ?? []),
  });
});

accounts.get("/:accountId/characters/:name", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["characters"]);
  const character = snapshots.get("characters")?.find((c) => c.name === req.params.name);
  if (!character) throw new HttpError(404, "Character not found.");
  res.json({ character: await characterDetail(character) });
});

accounts.get("/:accountId/storage", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["bank", "sharedInventory", "materials"]);
  const materials = snapshots.get("materials");
  const [bank, shared, stacks, categories] = await Promise.all([
    stackViews(snapshots.get("bank") ?? []),
    stackViews(snapshots.get("sharedInventory") ?? []),
    stackViews((materials ?? []).map(({ id, count, binding }) => ({ id, count, binding: binding as "Account" | undefined }))),
    materials ? lookupAll("materials") : [],
  ]);
  const inCategory = Map.groupBy(stacks.map((stack, i) => ({ stack: stack!, category: materials![i]!.category })), (m) => m.category);
  const names = new Map(categories.map((category) => [category.id, category]));
  res.json({
    problem: problem(snapshots.error("bank")),
    bank,
    shared,
    materials: [...inCategory]
      .map(([categoryId, entries]) => ({
        id: categoryId,
        name: names.get(categoryId)?.name ?? "Other",
        order: names.get(categoryId)?.order ?? 999,
        items: entries.map((entry) => entry.stack),
      }))
      .sort((a, b) => a.order - b.order),
  });
});

accounts.get("/:accountId/items/:itemId", async (req, res) => {
  const itemId = id.parse(req.params.itemId);
  const snapshots = await snapshotsFor(req, holdingKinds);
  const [items, prices] = await Promise.all([lookup("items", [itemId]), tradingPostPrices([itemId])]);
  const item = items.get(String(itemId));
  if (!item) throw new HttpError(404, "Item not found.");
  const places = [...(findHoldings(snapshots).get(itemId) ?? [])].map(([place, count]) => ({ place, count }));
  res.json({
    item: itemView(itemId, item),
    total: places.reduce((sum, { count }) => sum + count, 0),
    places,
    price: prices.get(itemId) ?? null,
    vendorValue: item.flags.includes("NoSell") ? null : item.vendor_value || null,
  });
});

accounts.get("/:accountId/wallet", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["wallet"]);
  res.json({ problem: problem(snapshots.error("wallet")), currencies: (await wallet(snapshots)) ?? [] });
});

accounts.get("/:accountId/value", async (req, res) => {
  const snapshots = await snapshotsFor(req, valueKinds);
  const errors = [snapshots.error("bank"), snapshots.error("characters"), snapshots.error("wallet"), snapshots.error("tpDelivery")];
  res.json({ problem: problem(errors.find(Boolean) ?? null), ...(await accountValue(snapshots)) });
});

accounts.get("/:accountId/trading-post", async (req, res) => {
  const snapshots = await snapshotsFor(req, tradingPostKinds);
  res.json({ problem: problem(snapshots.error("tpDelivery")), ...(await tradingPost(snapshots)) });
});

accounts.get("/:accountId/progress", async (req, res) => {
  const { id } = await ownAccount(req);
  const snapshots = await readSnapshots(id, ["wallet", "account", "achievements"]);
  res.json({
    problem: problem(snapshots.error("wallet") ?? snapshots.error("achievements") ?? snapshots.error("account")),
    ...(await progress(id, snapshots)),
  });
});

accounts.get("/:accountId/progress/currencies/:currencyId", async (req, res) => {
  const currencyId = id.parse(req.params.currencyId);
  res.json({ days: await currencyHistory((await ownAccount(req)).id, currencyId) });
});

accounts.get("/:accountId/sessions", async (req, res) => {
  const limit = z.coerce.number().int().min(1).max(50).default(15).parse(req.query.limit);
  res.json({ sessions: await playSessions((await ownAccount(req)).id, limit) });
});

accounts.get("/:accountId/sessions/:sessionId", async (req, res) => {
  const sessionId = z.uuid().safeParse(req.params.sessionId);
  const account = await ownAccount(req);
  const session = sessionId.success && (await playSession(account.id, sessionId.data));
  if (!session) throw new HttpError(404, "Session not found.");
  res.json(session);
});

accounts.get("/:accountId/dailies", async (req, res) => {
  const snapshots = await snapshotsFor(req, dailyKinds);
  const errors = [snapshots.error("vaultDaily"), snapshots.error("worldBosses")];
  res.json({ problem: problem(errors.find(Boolean) ?? null), ...(await dailies(snapshots)) });
});

accounts.get("/:accountId/weeklies", async (req, res) => {
  const account = await ownAccount(req);
  const snapshots = await readSnapshots(account.id, weeklyKinds);
  const errors = [snapshots.error("raids"), snapshots.error("vaultWeekly")];
  res.json({ problem: problem(errors.find(Boolean) ?? null), ...(await weeklies(account.id, snapshots)) });
});

accounts.get("/:accountId/achievements", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["account", "achievements"]);
  const [points, groups] = await Promise.all([
    achievements.achievementPoints(snapshots),
    achievements.achievementGroups(snapshots),
  ]);
  res.json({ problem: problem(snapshots.error("achievements")), points, groups });
});

accounts.get("/:accountId/achievements/tracked", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["achievements"]);
  const tracked = await trackedBy(req.user!.id);
  res.json({ achievements: await achievements.achievementsById(snapshots, [...tracked], tracked) });
});

accounts.get("/:accountId/achievements/near", async (req, res) => {
  const snapshots = await snapshotsFor(req, ["achievements"]);
  res.json({ achievements: await achievements.almostDone(snapshots, await trackedBy(req.user!.id), 30) });
});

accounts.get("/:accountId/achievements/categories/:categoryId", async (req, res) => {
  const categoryId = id.parse(req.params.categoryId);
  const snapshots = await snapshotsFor(req, ["achievements"]);
  const category = await achievements.achievementCategory(snapshots, categoryId, await trackedBy(req.user!.id));
  if (!category) throw new HttpError(404, "Category not found.");
  res.json(category);
});

accounts.get("/:accountId/search", async (req, res) => {
  const query = z.string().trim().min(2).max(80).parse(req.query.q);
  const snapshots = await snapshotsFor(req, holdingKinds);
  const holdings = findHoldings(snapshots);
  const items = await lookup("items", holdings.keys());
  const needle = query.toLowerCase();

  // % and _ mean something to LIKE, so escape them.
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const found = await db.$queryRaw<{ id: string; name: string; icon: string | null }[]>(Prisma.sql`
    SELECT "id", "data"->>'name' AS "name", "data"->>'icon' AS "icon" FROM "GameData"
    WHERE "kind" = 'achievements' AND "data"->>'name' ILIKE ${pattern}
    ORDER BY length("data"->>'name') LIMIT 10`);

  res.json({
    items: [...items.values()]
      .filter((item) => item.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 20)
      .map((item) => ({
        ...itemView(item.id, item),
        places: [...holdings.get(item.id)!].map(([place, count]) => ({ place, count })),
      })),
    achievements: found.map((row) => ({ id: Number(row.id), name: row.name, icon: iconUrl(row.icon ?? undefined) })),
  });
});
