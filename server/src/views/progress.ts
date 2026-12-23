import type { ProgressDay } from "../generated/prisma/client.js";
import { lookup } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import { SESSION_BREAK, type Gains } from "../gw2/progress.js";
import type { Snapshots } from "../gw2/sync.js";
import { db } from "../lib/db.js";
import { itemView } from "./items.js";
import { COIN, wallet } from "./wallet.js";

const dayName = (day: Date) => day.toISOString().slice(0, 10);

const inWallet = (day: Pick<ProgressDay, "wallet">, id: number) =>
  // The API leaves a currency out once it's spent down to nothing.
  day.wallet ? ((day.wallet as Record<string, number>)[id] ?? 0) : null;

export async function progress(gw2AccountId: string, snapshots: Snapshots) {
  const [rows, currencies] = await Promise.all([
    db.progressDay.findMany({ where: { gw2AccountId }, orderBy: { day: "asc" } }),
    wallet(snapshots),
  ]);
  return {
    days: rows.map((row) => ({
      day: dayName(row.day),
      coins: inWallet(row, COIN),
      points: row.points,
      masteryPoints: row.masteryPoints,
      wvwRank: row.wvwRank,
      playedSeconds: row.playedSeconds,
    })),
    currencies: (currencies ?? [])
      .filter((currency) => !currency.isCoin)
      .map(({ id, name, icon }) => ({ id, name, icon })),
  };
}

export async function currencyHistory(gw2AccountId: string, currencyId: number) {
  const rows = await db.progressDay.findMany({
    where: { gw2AccountId },
    orderBy: { day: "asc" },
    select: { day: true, wallet: true },
  });
  return rows.map((row) => ({ day: dayName(row.day), value: inWallet(row, currencyId) }));
}

const listed = { id: true, startedAt: true, endedAt: true, playedSeconds: true, gains: true } as const;
type Listed = { id: string; startedAt: Date; endedAt: Date; playedSeconds: number; gains: unknown };

async function summaries(rows: Listed[]) {
  const gains = rows.map((row) => row.gains as Gains);
  const currencies = await lookup(
    "currencies",
    gains.flatMap((gain) => Object.keys(gain.wallet)),
  );
  return rows.map((row, i) => {
    const { points, masteryPoints, wallet, items } = gains[i]!;
    const counts = Object.values(items);
    return {
      id: row.id,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      playedSeconds: row.playedSeconds,
      // When nothing was watching, all we know is that play happened somewhere in between.
      exact: row.endedAt.getTime() - row.startedAt.getTime() - row.playedSeconds * 1000 <= SESSION_BREAK,
      coins: wallet[COIN] ?? 0,
      points,
      masteryPoints,
      itemsGained: counts.filter((count) => count > 0).length,
      currencies: Object.entries(wallet)
        .filter(([id]) => Number(id) !== COIN && currencies.get(id)?.name)
        .map(([id, change]) => ({
          id: Number(id),
          order: currencies.get(id)!.order,
          name: currencies.get(id)!.name,
          icon: iconUrl(currencies.get(id)!.icon),
          change,
        }))
        .sort((a, b) => a.order - b.order),
    };
  });
}

export async function playSessions(gw2AccountId: string, limit: number) {
  return summaries(
    await db.playSession.findMany({
      where: { gw2AccountId },
      orderBy: { endedAt: "desc" },
      take: limit,
      select: listed,
    }),
  );
}

const RARITIES = ["Legendary", "Ascended", "Exotic", "Rare", "Masterwork", "Fine", "Basic", "Junk"];

export async function playSession(gw2AccountId: string, id: string) {
  const row = await db.playSession.findFirst({ where: { id, gw2AccountId }, select: listed });
  if (!row) return null;
  const changes = Object.entries((row.gains as unknown as Gains).items);
  const known = await lookup(
    "items",
    changes.map(([itemId]) => itemId),
  );
  const items = changes
    .map(([itemId, change]) => ({ ...itemView(Number(itemId), known.get(itemId)), change }))
    .sort((a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity) || Math.abs(b.change) - Math.abs(a.change));
  return { session: (await summaries([row]))[0]!, items };
}
