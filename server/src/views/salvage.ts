import type { TradingPostPrice } from "../gw2/prices.js";
import { afterFees } from "../gw2/prices.js";
import type { Item } from "../gw2/types.js";

const ECTO = 19721;
const CRYSTALLINE_DUST = 24277;
const [MITHRIL, ELDER_WOOD, SILK, THICK_LEATHER] = [19700, 19722, 19748, 19729];
const [ORICHALCUM, ANCIENT_WOOD, GOSSAMER, HARDENED_LEATHER] = [19701, 19725, 19745, 19732];
const LUCENT_MOTE = 89140;

interface Recipe {
  yields: [id: number, average: number][];
  cost: number;
  kit: string;
}

const MASTER = { cost: 60, kit: "Master's kit or Silver-Fed" };
const BASIC = { cost: 3, kit: "Basic kit or Copper-Fed" };

// Average results per item, from the wiki's salvage research. Luck and the rarest drops are left out.
// https://wiki.guildwars2.com/wiki/Category:Salvage_rates
const byItem: Record<number, Recipe> = {
  // Piece of Rare Unidentified Gear, unopened
  83008: {
    ...MASTER,
    yields: [
      [ECTO, 0.876],
      [MITHRIL, 0.488],
      [ELDER_WOOD, 0.318],
      [SILK, 0.337],
      [THICK_LEATHER, 0.346],
      [ORICHALCUM, 0.041],
      [ANCIENT_WOOD, 0.025],
      [GOSSAMER, 0.018],
      [HARDENED_LEATHER, 0.018],
      [LUCENT_MOTE, 0.239],
    ],
  },
  // Piece of Unidentified Gear
  84731: {
    ...BASIC,
    yields: [
      [MITHRIL, 0.452],
      [ELDER_WOOD, 0.314],
      [SILK, 0.309],
      [THICK_LEATHER, 0.317],
      [ORICHALCUM, 0.04],
      [ANCIENT_WOOD, 0.022],
      [GOSSAMER, 0.017],
      [HARDENED_LEATHER, 0.019],
      [LUCENT_MOTE, 0.22],
    ],
  },
  // Piece of Common Unidentified Gear
  85016: {
    ...BASIC,
    yields: [
      [MITHRIL, 0.45],
      [ELDER_WOOD, 0.308],
      [SILK, 0.306],
      [THICK_LEATHER, 0.324],
      [ORICHALCUM, 0.041],
      [ANCIENT_WOOD, 0.024],
      [GOSSAMER, 0.017],
      [HARDENED_LEATHER, 0.017],
      [LUCENT_MOTE, 0.022],
    ],
  },
  [ECTO]: { ...MASTER, yields: [[CRYSTALLINE_DUST, 1.857]] },
};

// Rare and exotic gear from level 68 gives ecto. It also gives some ore, wood, cloth or leather, which we don't count.
const ectoGear: Recipe = { ...MASTER, yields: [[ECTO, 0.88]] };

const GEAR = new Set(["Armor", "Weapon", "Trinket", "Back"]);
export const isGear = (item: Item) => GEAR.has(item.type);

function recipeFor(item: Item): Recipe | null {
  if (item.flags.includes("NoSalvage")) return null;
  if (byItem[item.id]) return byItem[item.id]!;
  return isGear(item) && item.level >= 68 && (item.rarity === "Rare" || item.rarity === "Exotic") ? ectoGear : null;
}

export const salvageMaterials = [
  ECTO,
  CRYSTALLINE_DUST,
  MITHRIL,
  ELDER_WOOD,
  SILK,
  THICK_LEATHER,
  ORICHALCUM,
  ANCIENT_WOOD,
  GOSSAMER,
  HARDENED_LEATHER,
  LUCENT_MOTE,
];

export interface SalvageEstimate {
  worth: number;
  kit: string;
}

/** What salvaging this many is worth on average, selling the materials right away and paying for the kit. */
export function salvageEstimate(
  item: Item,
  count: number,
  prices: Map<number, TradingPostPrice>,
): SalvageEstimate | null {
  const recipe = recipeFor(item);
  if (!recipe) return null;
  const materials = recipe.yields.reduce((sum, [id, average]) => sum + (prices.get(id)?.buy ?? 0) * average * count, 0);
  if (!materials) return null;
  return { worth: afterFees(Math.round(materials)) - recipe.cost * count, kit: recipe.kit };
}
