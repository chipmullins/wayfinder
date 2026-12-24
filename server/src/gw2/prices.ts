import { listIds, lookup } from "./gamedata.js";

export interface TradingPostPrice {
  /** Highest buy offer: what you get by selling right away. */
  buy: number | null;
  /** Lowest listing: what you pay to buy right away. */
  sell: number | null;
}

/** Current Trading Post prices, at most 5 minutes old. Items that can't be traded are left out. */
export async function tradingPostPrices(ids: Iterable<number>): Promise<Map<number, TradingPostPrice>> {
  const prices = await lookup("commerce/prices", ids);
  return new Map(
    [...prices.values()].map(({ id, buys, sells }) => [
      id,
      { buy: buys.unit_price || null, sell: sells.unit_price || null },
    ]),
  );
}

export const tradeableIds = () => listIds("commerce/prices");

/** Searching goes by name, so everything on the Trading Post has to be in the database. The first time takes a few minutes. */
export async function loadTradeable(): Promise<void> {
  const ids = await tradeableIds();
  // A few requests at a time, so players' own requests don't have to queue behind all of them.
  for (let i = 0; i < ids.length; i += 800) await lookup("items", ids.slice(i, i + 800));
}

/** What a sale of this total pays out: 5% goes on listing and 10% on selling, and each fee is at least 1 copper. */
export function afterFees(copper: number): number {
  if (copper <= 0) return 0;
  const fee = (rate: number) => Math.max(1, Math.round(copper * rate));
  return Math.max(0, copper - fee(0.05) - fee(0.1));
}
