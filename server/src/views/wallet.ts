import { lookupAll } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import type { Snapshots } from "../gw2/sync.js";
import { plainText } from "./details.js";

export const COIN = 1;

export async function wallet(snapshots: Snapshots) {
  const held = snapshots.get("wallet");
  if (!held) return null;
  const amounts = new Map(held.map((entry) => [entry.id, entry.value]));
  const currencies = (await lookupAll("currencies")).filter((currency) => currency.name);
  return currencies
    .filter((currency) => amounts.has(currency.id))
    .sort((a, b) => a.order - b.order)
    .map((currency) => ({
      id: currency.id,
      name: currency.name,
      description: plainText(currency.description),
      icon: iconUrl(currency.icon),
      amount: amounts.get(currency.id)!,
      isCoin: currency.id === COIN,
    }));
}
