import { lookup } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import type { Snapshots } from "../gw2/sync.js";
import type { Item, ItemStack, SnapshotKind } from "../gw2/types.js";

export interface ItemView {
  id: number;
  name: string;
  rarity: string;
  type: string;
  level: number;
  icon: string | null;
  description: string;
  chatLink: string | null;
}

export interface StackView extends ItemView {
  count: number;
  charges?: number;
  binding?: string;
  boundTo?: string;
}

/** Game text comes with colour tags and line breaks meant for the game client. */
export const plainText = (text = "") =>
  text
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?c[^>]*>/gi, "")
    .trim();

export function itemView(id: number, item: Item | undefined): ItemView {
  return {
    id,
    name: item?.name || `Item ${id}`,
    rarity: item?.rarity ?? "Basic",
    type: spaced(item?.details?.type ?? item?.type ?? "Unknown"),
    level: item?.level ?? 0,
    icon: iconUrl(item?.icon),
    description: plainText(item?.description),
    chatLink: item?.chat_link ?? null,
  };
}

export const spaced = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2");

export function stackView(stack: ItemStack, items: Map<string, Item>): StackView {
  return {
    ...itemView(stack.id, items.get(String(stack.id))),
    count: stack.count,
    charges: stack.charges,
    binding: stack.binding,
    boundTo: stack.bound_to,
  };
}

export async function stackViews(slots: (ItemStack | null)[]): Promise<(StackView | null)[]> {
  const items = await lookup("items", slots.flatMap((slot) => (slot ? [slot.id] : [])));
  return slots.map((slot) => slot && stackView(slot, items));
}

export const holdingKinds: SnapshotKind[] = ["bank", "sharedInventory", "materials", "characters"];

/** Everywhere the account keeps each item: id → place → count. */
export function findHoldings(snapshots: Snapshots): Map<number, Map<string, number>> {
  const holdings = new Map<number, Map<string, number>>();
  const add = (id: number, place: string, count: number) => {
    if (!count) return;
    const places = holdings.get(id) ?? new Map<string, number>();
    places.set(place, (places.get(place) ?? 0) + count);
    holdings.set(id, places);
  };
  for (const slot of snapshots.get("bank") ?? []) if (slot) add(slot.id, "Bank", slot.count);
  for (const slot of snapshots.get("sharedInventory") ?? []) if (slot) add(slot.id, "Shared slots", slot.count);
  for (const slot of snapshots.get("materials") ?? []) add(slot.id, "Material storage", slot.count);
  for (const character of snapshots.get("characters") ?? []) {
    for (const bag of character.bags ?? []) {
      for (const slot of bag?.inventory ?? []) if (slot) add(slot.id, character.name, slot.count);
    }
    for (const piece of character.equipment ?? []) {
      // Legendary armory pieces are shared by every character, so they aren't a separate copy.
      if (!(piece as { location?: string }).location?.includes("LegendaryArmory")) add(piece.id, character.name, 1);
    }
  }
  return holdings;
}
