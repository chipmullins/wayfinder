import { lookup } from "../gw2/gamedata.js";
import { loadTradeable, tradingPostPrices, type TradingPostPrice } from "../gw2/prices.js";
import { syncTrades } from "../gw2/sync.js";
import { coins } from "../lib/coins.js";
import { db } from "../lib/db.js";
import { alertUser } from "./alerts.js";

const MINUTE = 60_000;
const DAY = 86_400_000;
// The API itself only updates orders and prices every 5 minutes.
const CHECK_PRICES_EVERY = 5 * MINUTE;
const CHECK_TRADES_EVERY = 10 * MINUTE;

export const SIDES = ["buy", "sell"] as const;
export type Side = (typeof SIDES)[number];

/** Someone buying cares about the lowest listing, someone selling about the highest offer. */
export const currentPrice = (side: Side, price: TradingPostPrice | undefined) =>
  (side === "buy" ? price?.sell : price?.buy) ?? null;

export function isReached(side: Side, wanted: number, price: TradingPostPrice | undefined): boolean {
  const current = currentPrice(side, price);
  return current !== null && (side === "buy" ? current <= wanted : current >= wanted);
}

export async function checkPrices() {
  const watches = await db.priceWatch.findMany({ where: { reachedAt: null } });
  if (!watches.length) return;
  const prices = await tradingPostPrices(watches.map((watch) => watch.itemId));
  const reached = watches.filter((watch) => isReached(watch.side as Side, watch.price, prices.get(watch.itemId)));
  if (!reached.length) return;
  const items = await lookup(
    "items",
    reached.map((watch) => watch.itemId),
  );
  for (const watch of reached) {
    // Only if it's still the same watch, because the player may have changed or removed it meanwhile.
    const { count } = await db.priceWatch.updateMany({
      where: { id: watch.id, price: watch.price, reachedAt: null },
      data: { reachedAt: new Date() },
    });
    if (!count) continue;
    const side = watch.side as Side;
    const now = coins(currentPrice(side, prices.get(watch.itemId))!);
    await alertUser(watch.userId, "prices", {
      title: items.get(String(watch.itemId))?.name || `Item ${watch.itemId}`,
      body: side === "buy" ? `Now listed for ${now}.` : `The highest offer is now ${now}.`,
      tag: `watch-${watch.id}`,
      url: "/trading-post",
      expires: Date.now() + DAY,
    });
  }
}

/** Checks orders for everyone who wants trade alerts, unless a full sync just did. */
export async function checkTrades(now = Date.now()) {
  const accounts = await db.gw2Account.findMany({
    where: {
      keyInvalid: false,
      permissions: { has: "tradingpost" },
      lastSyncedAt: { lt: new Date(now - CHECK_TRADES_EVERY) },
      user: {
        suspendedAt: null,
        sessions: { some: { expiresAt: { gt: new Date(now) }, pushDevices: { some: { topics: { has: "trades" } } } } },
      },
    },
  });
  for (const account of accounts) {
    await syncTrades(account).catch((err) => console.error(`Trade check failed for ${account.id}:`, err.message));
  }
}

function every(ms: number, name: string, job: () => Promise<void>): () => void {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    await job()
      .catch((err) => console.error(`${name}:`, (err as Error).message))
      .finally(() => (busy = false));
  }, ms);
  return () => clearInterval(timer);
}

export function startTradingLoops(): () => void {
  const stops = [
    every(CHECK_PRICES_EVERY, "Price watches", checkPrices),
    every(CHECK_TRADES_EVERY, "Trade alerts", checkTrades),
    // Picks up items added to the game while the server runs.
    every(DAY, "Trading Post items", loadTradeable),
  ];
  return () => stops.forEach((stop) => stop());
}
