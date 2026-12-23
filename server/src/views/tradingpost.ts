import { lookup } from "../gw2/gamedata.js";
import { tradingPostPrices } from "../gw2/prices.js";
import type { Snapshots } from "../gw2/sync.js";
import type { SnapshotKind, Transaction } from "../gw2/types.js";
import { itemView } from "./items.js";

export const tradingPostKinds: SnapshotKind[] = ["tpBuying", "tpSelling", "tpBought", "tpSold", "tpDelivery"];

const HISTORY = 100;
const time = (value: string) => Date.parse(value);

/** Orders for the same item at the same price read as one. */
function merge(orders: Transaction[]): Transaction[] {
  const merged = new Map<string, Transaction>();
  for (const order of orders) {
    const key = `${order.item_id}:${order.price}`;
    const seen = merged.get(key);
    merged.set(
      key,
      seen
        ? {
            ...seen,
            quantity: seen.quantity + order.quantity,
            created: time(order.created) < time(seen.created) ? order.created : seen.created,
          }
        : order,
    );
  }
  return [...merged.values()].sort((a, b) => time(b.created) - time(a.created));
}

export async function tradingPost(snapshots: Snapshots) {
  const buying = merge(snapshots.get("tpBuying") ?? []);
  const selling = merge(snapshots.get("tpSelling") ?? []);
  const finished = [
    ...(snapshots.get("tpBought") ?? []).map((trade) => ({ ...trade, side: "bought" as const })),
    ...(snapshots.get("tpSold") ?? []).map((trade) => ({ ...trade, side: "sold" as const })),
  ]
    .sort((a, b) => time(b.purchased ?? b.created) - time(a.purchased ?? a.created))
    .slice(0, HISTORY);
  const delivery = snapshots.get("tpDelivery") ?? null;

  const open = [...buying, ...selling];
  const [items, prices] = await Promise.all([
    lookup("items", [...open, ...finished].map((t) => t.item_id).concat(delivery?.items.map((i) => i.id) ?? [])),
    tradingPostPrices(open.map((t) => t.item_id)),
  ]);
  const view = (id: number) => itemView(id, items.get(String(id)));
  const total = (orders: Transaction[]) => orders.reduce((sum, t) => sum + t.price * t.quantity, 0);
  const order = (t: Transaction, best: number | null, beaten: boolean) => ({
    id: t.id,
    item: view(t.item_id),
    price: t.price,
    quantity: t.quantity,
    created: t.created,
    best,
    beaten,
  });

  return {
    synced: Boolean(delivery),
    delivery: delivery && {
      coins: delivery.coins,
      items: delivery.items.map(({ id, count }) => ({ ...view(id), count })),
    },
    buying: {
      total: total(buying),
      orders: buying.map((t) => {
        const best = prices.get(t.item_id)?.buy ?? null;
        return order(t, best, best !== null && best > t.price);
      }),
    },
    selling: {
      total: total(selling),
      orders: selling.map((t) => {
        const best = prices.get(t.item_id)?.sell ?? null;
        return order(t, best, best !== null && best < t.price);
      }),
    },
    history: finished.map((t) => ({
      id: t.id,
      side: t.side,
      item: view(t.item_id),
      price: t.price,
      quantity: t.quantity,
      when: t.purchased ?? t.created,
    })),
  };
}
