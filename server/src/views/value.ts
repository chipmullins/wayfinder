import { lookup } from "../gw2/gamedata.js";
import { afterFees, tradingPostPrices, type TradingPostPrice } from "../gw2/prices.js";
import type { Snapshots } from "../gw2/sync.js";
import type { Item, ItemStack, SnapshotKind } from "../gw2/types.js";
import { itemView, type ItemView } from "./items.js";
import { isGear, salvageEstimate, salvageMaterials } from "./salvage.js";
import { COIN } from "./wallet.js";

export const valueKinds: SnapshotKind[] = [
  "wallet",
  "bank",
  "sharedInventory",
  "materials",
  "characters",
  "tpBuying",
  "tpSelling",
  "tpDelivery",
];

/** `now` is what you'd get selling right away, `listed` what you'd get at the lowest listing. Both are after fees, in copper. */
export interface Worth {
  now: number;
  listed: number;
}

export type Action = "sell" | "vendor" | "salvage" | "keep";
export interface Suggestion {
  item: ItemView;
  count: number;
  bound: boolean;
  action: Action;
  /** Left out when the action speaks for itself. */
  reason: string | null;
  worth: Worth;
  places: { place: string; count: number }[];
}

/** One stack of each material is worth keeping around for crafting. */
const KEEP_MATERIALS = 250;
const MAX_ROWS = 200;

interface Holding {
  id: number;
  bound: boolean;
  count: number;
  places: Map<string, number>;
}

/** Everything the account could part with, which leaves out gear that's being worn. */
function looseItems(snapshots: Snapshots): Holding[] {
  const found = new Map<string, Holding>();
  const add = (stack: Pick<ItemStack, "id" | "count"> & { binding?: string }, place: string) => {
    if (!stack.count) return;
    const bound = Boolean(stack.binding);
    const key = `${stack.id}:${bound}`;
    const holding = found.get(key) ?? { id: stack.id, bound, count: 0, places: new Map<string, number>() };
    holding.count += stack.count;
    holding.places.set(place, (holding.places.get(place) ?? 0) + stack.count);
    found.set(key, holding);
  };
  for (const slot of snapshots.get("bank") ?? []) if (slot) add(slot, "Bank");
  for (const slot of snapshots.get("sharedInventory") ?? []) if (slot) add(slot, "Shared slots");
  for (const slot of snapshots.get("materials") ?? []) add(slot, "Material storage");
  for (const character of snapshots.get("characters") ?? []) {
    for (const bag of character.bags ?? []) {
      for (const slot of bag?.inventory ?? []) if (slot) add(slot, character.name);
    }
  }
  return [...found.values()];
}

const vendorPrice = (item: Item | undefined) => (!item || item.flags.includes("NoSell") ? 0 : item.vendor_value);

function worthOf(item: Item | undefined, price: TradingPostPrice | undefined, count: number, bound: boolean): Worth {
  const vendor = vendorPrice(item) * count;
  if (bound || !price) return { now: vendor, listed: vendor };
  const now = Math.max(vendor, afterFees((price.buy ?? 0) * count));
  return { now, listed: Math.max(now, afterFees((price.sell ?? 0) * count)) };
}

const SELLABLE = new Set([
  "UpgradeComponent",
  "Container",
  "Trophy",
  "CraftingMaterial",
  "Relic",
  "MiniPet",
  "Recipe",
  "Key",
]);

type Advice = Pick<Suggestion, "action" | "reason" | "worth">;

export function advise(
  item: Item,
  count: number,
  bound: boolean,
  price: TradingPostPrice | undefined,
  prices: Map<number, TradingPostPrice>,
): Advice {
  const worth = worthOf(item, price, count, bound);
  const vendor = vendorPrice(item) * count;
  const keep = (reason: string): Advice => ({ action: "keep", reason, worth });

  if (item.rarity === "Junk")
    return vendor
      ? { action: "vendor", reason: "Junk. Any merchant will buy it.", worth: { now: vendor, listed: vendor } }
      : keep("Can't be sold.");
  if (item.rarity === "Legendary" || item.rarity === "Ascended")
    return keep(`${item.rarity} items are hard to replace.`);

  const salvage = salvageEstimate(item, count, prices);
  const salvageAdvice = (reason: string): Advice => ({
    action: "salvage",
    reason,
    worth: { now: salvage!.worth, listed: salvage!.worth },
  });

  if (bound || !price) {
    if (salvage && isGear(item) && item.rarity === "Rare" && salvage.worth > vendor)
      return salvageAdvice(`Can't be traded, but it salvages into ecto. Use a ${salvage.kit}.`);
    return keep(bound ? "Bound, so it can't be traded." : "Can't be traded.");
  }
  if (!isGear(item) && !SELLABLE.has(item.type)) return keep("You can use this yourself.");
  if (salvage && salvage.worth > worth.now)
    return salvageAdvice(`The materials are worth more than the item. Use a ${salvage.kit}.`);
  if (!worth.listed) return keep("Nobody is trading this right now.");
  if (vendor && vendor >= worth.now) {
    if (worth.listed <= vendor)
      return { action: "vendor", reason: "A merchant pays at least as much as the Trading Post.", worth };
    return { action: "sell", reason: "Buy offers are lower than a merchant pays, so list it instead.", worth };
  }
  return { action: "sell", reason: worth.now ? null : "Nobody has made an offer, so list it.", worth };
}

export async function accountValue(snapshots: Snapshots) {
  const holdings = looseItems(snapshots);
  const delivery = snapshots.get("tpDelivery");
  const selling = snapshots.get("tpSelling");
  const buying = snapshots.get("tpBuying");
  const ids = [...holdings.map((h) => h.id), ...(delivery?.items ?? []).map((i) => i.id)];
  const [items, prices] = await Promise.all([lookup("items", ids), tradingPostPrices([...ids, ...salvageMaterials])]);
  const itemOf = (id: number) => items.get(String(id));

  const places = new Map<string, Worth>();
  const addTo = (place: string, { now, listed }: Worth) => {
    const sum = places.get(place) ?? { now: 0, listed: 0 };
    places.set(place, { now: sum.now + now, listed: sum.listed + listed });
  };
  for (const { id, bound, places: kept } of holdings) {
    for (const [place, count] of kept) addTo(place, worthOf(itemOf(id), prices.get(id), count, bound));
  }

  const inMaterials = new Set((snapshots.get("materials") ?? []).map((m) => m.id));
  const suggestions: Suggestion[] = [];
  for (const { id, bound, count, places: kept } of holdings) {
    const item = itemOf(id);
    if (!item) continue;
    const suggest = (amount: number, advice: Advice) =>
      suggestions.push({
        item: itemView(id, item),
        count: amount,
        bound,
        ...advice,
        places: [...kept].map(([place, n]) => ({ place, count: n })),
      });
    const advice = (amount: number) => advise(item, amount, bound, prices.get(id), prices);
    if (!inMaterials.has(id) || bound) {
      suggest(count, advice(count));
      continue;
    }
    const spare = Math.max(0, count - KEEP_MATERIALS);
    suggest(count - spare, {
      action: "keep",
      reason: `A crafting material. One stack of ${KEEP_MATERIALS} is handy to have.`,
      worth: worthOf(item, prices.get(id), count - spare, bound),
    });
    if (spare) suggest(spare, advice(spare));
  }
  suggestions.sort(
    (a, b) => b.worth.now - a.worth.now || b.worth.listed - a.worth.listed || a.item.name.localeCompare(b.item.name),
  );

  const group = (actions: Action[]) => {
    const rows = suggestions.filter((s) => actions.includes(s.action));
    return {
      total: rows.reduce((sum, { worth }) => ({ now: sum.now + worth.now, listed: sum.listed + worth.listed }), {
        now: 0,
        listed: 0,
      }),
      count: rows.length,
      rows: rows.slice(0, MAX_ROWS),
    };
  };

  const same = (copper: number): Worth => ({ now: copper, listed: copper });
  const parts: { name: string; note?: string; worth: Worth }[] = [];
  const coin = snapshots.get("wallet")?.find((entry) => entry.id === COIN)?.value;
  if (coin !== undefined) parts.push({ name: "Coin", worth: same(coin) });
  if (delivery) {
    const waiting = delivery.items.map(({ id, count }) => worthOf(itemOf(id), prices.get(id), count, false));
    parts.push({
      name: "Trading Post pickup",
      worth: waiting.reduce(
        (sum, w) => ({ now: sum.now + w.now, listed: sum.listed + w.listed }),
        same(delivery.coins),
      ),
    });
  }
  if (buying)
    parts.push({
      name: "Buy orders",
      note: "Coin you get back if you cancel",
      worth: same(buying.reduce((sum, t) => sum + t.price * t.quantity, 0)),
    });
  if (selling)
    parts.push({
      name: "Items you're selling",
      note: "At your prices, after the 10% sale fee",
      worth: same(selling.reduce((sum, t) => sum + Math.round(t.price * t.quantity * 0.9), 0)),
    });
  for (const [name, worth] of places) parts.push({ name, worth });
  const worthwhile = parts
    .filter((part) => part.worth.now || part.worth.listed)
    .sort((a, b) => b.worth.now - a.worth.now);

  return {
    total: worthwhile.reduce((sum, { worth }) => ({ now: sum.now + worth.now, listed: sum.listed + worth.listed }), {
      now: 0,
      listed: 0,
    }),
    parts: worthwhile,
    suggestions: { sell: group(["sell", "vendor"]), salvage: group(["salvage"]), keep: group(["keep"]) },
  };
}
