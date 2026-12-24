import { lookup } from "../gw2/gamedata.js";
import type { Snapshots } from "../gw2/sync.js";
import type { Transaction } from "../gw2/types.js";
import { coins } from "../lib/coins.js";
import { alertUser } from "./alerts.js";
import type { Alert } from "./push.js";

const DAY = 86_400_000;
/** Buying or selling right away also ends up in the history, but nobody needs an alert about what they just did. */
const RIGHT_AWAY = 60_000;

/** What finished since the last look. An order can fill bit by bit, and then only the new part counts. */
export function newTrades(before: Transaction[], after: Transaction[], now = Date.now()): Transaction[] {
  const seen = new Map(before.map((trade) => [trade.id, trade.quantity]));
  return after.flatMap((trade) => {
    const purchased = Date.parse(trade.purchased ?? "");
    const quantity = trade.quantity - (seen.get(trade.id) ?? 0);
    const recent = purchased > now - DAY && purchased - Date.parse(trade.created) > RIGHT_AWAY;
    return recent && quantity > 0 ? [{ ...trade, quantity }] : [];
  });
}

export function tradeAlert(side: "sold" | "bought", trades: Transaction[], nameOf: (id: number) => string): Alert {
  const counts = new Map<number, number>();
  for (const trade of trades) counts.set(trade.item_id, (counts.get(trade.item_id) ?? 0) + trade.quantity);
  const names = [...counts].map(([id, count]) => (count > 1 ? `${count.toLocaleString("en-US")} × ` : "") + nameOf(id));
  const more = names.length > 3 ? `, and ${names.length - 3} more` : "";
  const total = trades.reduce((sum, trade) => sum + trade.price * trade.quantity, 0);
  const list = names.slice(0, 3).join(", ") + more;
  return {
    title: side === "sold" ? `Sold: ${list}` : `Bought: ${list}`,
    // The 5% listing fee was paid up front, so only the 10% sale fee comes off here.
    body:
      side === "sold"
        ? `${coins(Math.round(total * 0.9))} after the sale fee is waiting for you.`
        : `Your order filled for ${coins(total)}. It's ready to pick up.`,
    tag: `${side}-${trades.map((trade) => trade.id).join("-")}`.slice(0, 200),
    url: "/trading-post",
    expires: Date.now() + DAY,
  };
}

/** Compares the history before and after a sync. Returns whether anything new finished. */
export async function sendTradeAlerts(userId: string, before: Snapshots, after: Snapshots): Promise<boolean> {
  let found = false;
  for (const [kind, side] of [
    ["tpSold", "sold"],
    ["tpBought", "bought"],
  ] as const) {
    const old = before.get(kind);
    // The first look only says where things stand.
    if (!old) continue;
    const trades = newTrades(old, after.get(kind) ?? []);
    if (!trades.length) continue;
    found = true;
    try {
      const ids = trades.map((trade) => trade.item_id);
      const items = await lookup("items", ids);
      await alertUser(
        userId,
        "trades",
        tradeAlert(side, trades, (id) => items.get(String(id))?.name || `Item ${id}`),
      );
    } catch (err) {
      console.error("Couldn't send trade alerts:", (err as Error).message);
    }
  }
  return found;
}
