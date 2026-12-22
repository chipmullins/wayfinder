import { lookup } from "./gamedata.js";

/** Prices for one item, in copper. Null means nobody is buying or selling right now. */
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
    [...prices.values()].map(({ id, buys, sells }) => [id, { buy: buys.unit_price || null, sell: sells.unit_price || null }]),
  );
}

/** What a sale of this total pays out: 5% goes on listing and 10% on selling, and each fee is at least 1 copper. */
export function afterFees(copper: number): number {
  if (copper <= 0) return 0;
  const fee = (rate: number) => Math.max(1, Math.round(copper * rate));
  return Math.max(0, copper - fee(0.05) - fee(0.1));
}
