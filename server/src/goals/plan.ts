import type { Recipe, RecipeBook } from "./recipes.js";

export const COIN = 1;

/** How to get what's still missing. "earn" means playing for it, since nobody sells it and no recipe makes it. */
export type Method = "have" | "buy" | "earn" | Recipe["source"];
/** The player's picks: item id → key of an option. */
export type Choices = Record<string, string>;

/** One way to get an item. A null recipe is the Trading Post. */
export interface Option {
  key: string;
  recipe: Recipe | null;
}

export interface Step {
  kind: "item" | "currency";
  id: number;
  need: number;
  /** How many of those you already have, not counting any that another part of the plan uses. */
  have: number;
  /** Left over from a batch made for another part of the plan. */
  spare: number;
  missing: number;
  method: Method;
  /** Times to craft, forge or buy from the vendor. */
  times?: number;
  /** Average result of one try, for recipes that can fail. */
  average?: number;
  disciplines?: string[];
  rating?: number;
  /** Set when there's more than one way to get it. The one in use has the key in `chosen`. */
  options?: Option[];
  chosen?: string;
  parts: Step[];
}

export interface PlanInput {
  book: RecipeBook;
  stock: Map<number, number>;
  wallet: Map<number, number>;
  /** Lowest listings in copper. Leave out anything you can't buy. */
  prices: Map<number, number>;
  choices?: Choices;
}

export interface Plan {
  root: Step;
  /** From 0 to 1. Each part of a recipe weighs the same. */
  progress: number;
  /** Copper to finish: everything on the shopping list and what vendors charge. */
  cost: number;
  vendorCoin: number;
  shopping: { id: number; count: number; each: number }[];
  currencies: { id: number; need: number; have: number }[];
  earn: { id: number; count: number }[];
}

/** What one costs: copper, plus how many other things you'd have to earn or spend for it. */
interface Estimate {
  coin: number;
  extras: number;
}

interface Way extends Option {
  estimate: Estimate;
}

/** Costs that are only coin come first. Then recipes come before vendors, since the best vendor prices tend to be limited to a few per week. */
const byPreference = (a: Way, b: Way) =>
  Number(a.estimate.extras > 0) - Number(b.estimate.extras > 0) ||
  (a.estimate.extras > 0 ? Number(a.recipe?.source === "vendor") - Number(b.recipe?.source === "vendor") : 0) ||
  a.estimate.extras - b.estimate.extras ||
  a.estimate.coin - b.estimate.coin;

const keyOf = (recipe: Recipe) =>
  `${recipe.source}:${recipe.count}:${recipe.ingredients.map(([kind, id, count]) => `${kind.charAt(0)}${id}x${count}`).join()}`;

/** Vendor prices are all worth showing. For crafting and the Mystic Forge, the cheapest recipe will do. */
function worthOffering(ways: Way[]): Way[] {
  const seen = new Set<string>();
  return ways.filter(({ recipe }) => {
    if (!recipe || recipe.source === "vendor") return true;
    if (seen.has(recipe.source)) return false;
    return seen.add(recipe.source);
  });
}

export function makePlan(
  itemId: number,
  quantity: number,
  { book, stock, wallet, prices, choices = {} }: PlanInput,
): Plan {
  const items = new Map(stock);
  const purse = new Map(wallet);
  const leftovers = new Map<number, number>();
  const known = new Map<number, Way[]>();
  const visiting = new Set<number>();

  /** Every way to get an item from scratch, cheapest first. A null recipe is the Trading Post. */
  function waysTo(id: number): Way[] {
    const done = known.get(id);
    if (done) return done;
    visiting.add(id);
    const ways: Way[] = [];
    const price = prices.get(id);
    if (price) ways.push({ key: "buy", recipe: null, estimate: { coin: price, extras: 0 } });
    for (const recipe of book.get(id) ?? []) {
      // Vendors trade some things back and forth. Going round in circles gets you nowhere.
      if (recipe.ingredients.some(([kind, part]) => kind === "item" && visiting.has(part))) continue;
      const estimate = { coin: 0, extras: 0 };
      for (const [kind, part, count] of recipe.ingredients) {
        if (kind === "currency") {
          if (part === COIN) estimate.coin += count;
          else estimate.extras += 1;
          continue;
        }
        const best = waysTo(part)[0]?.estimate ?? { coin: 0, extras: 1 };
        estimate.coin += best.coin * count;
        estimate.extras += best.extras;
      }
      ways.push({ key: keyOf(recipe), recipe, estimate: { ...estimate, coin: estimate.coin / recipe.count } });
    }
    visiting.delete(id);
    ways.sort(byPreference);
    known.set(id, ways);
    return ways;
  }

  function take(pool: Map<number, number>, id: number, need: number): number {
    const used = Math.min(pool.get(id) ?? 0, need);
    if (used) pool.set(id, pool.get(id)! - used);
    return used;
  }

  /** Whether the wallet covers a vendor's price, so the plan can lean on currencies the player has plenty of. */
  function canPay(recipe: Recipe, amount: number): boolean {
    const times = Math.ceil(amount / recipe.count);
    return (
      recipe.source === "vendor" &&
      recipe.ingredients.every(
        ([kind, id, count]) => kind === "currency" && (id === COIN || (purse.get(id) ?? 0) >= count * times),
      )
    );
  }

  function currency(id: number, need: number): Step {
    const have = id === COIN ? 0 : take(purse, id, need);
    return {
      kind: "currency",
      id,
      need,
      have,
      spare: 0,
      missing: need - have,
      method: have >= need ? "have" : "earn",
      parts: [],
    };
  }

  function item(id: number, need: number, above: number[]): Step {
    const isGoal = !above.length;
    // Owning one already doesn't finish the goal of making another.
    const have = isGoal ? 0 : take(items, id, need);
    const spare = isGoal ? 0 : take(leftovers, id, need - have);
    const missing = need - have - spare;
    const step: Step = { kind: "item", id, need, have, spare, missing, method: "have", parts: [] };
    if (!missing) return step;

    const path = [...above, id];
    const ways = waysTo(id).filter(
      ({ recipe }) => !recipe?.ingredients.some(([kind, part]) => kind === "item" && path.includes(part)),
    );
    // Buying the goal itself wouldn't leave much to plan.
    const offered = worthOffering(isGoal && ways.some((way) => way.recipe) ? ways.filter((way) => way.recipe) : ways);
    const [first] = offered;
    const affordable =
      first?.recipe?.source === "vendor" ? offered.find(({ recipe }) => recipe && canPay(recipe, missing)) : undefined;
    const way = offered.find((option) => option.key === choices[id]) ?? affordable ?? first;
    if (offered.length > 1) {
      step.options = offered.map(({ key, recipe }) => ({ key, recipe }));
      step.chosen = way!.key;
    }
    if (!way) return { ...step, method: "earn" };
    if (!way.recipe) return { ...step, method: "buy" };

    const { recipe } = way;
    const times = Math.ceil(missing / recipe.count);
    const isGamble = recipe.count < 1;
    if (!isGamble && !isGoal) leftovers.set(id, (leftovers.get(id) ?? 0) + times * recipe.count - missing);
    return {
      ...step,
      method: recipe.source,
      times,
      average: isGamble ? recipe.count : undefined,
      disciplines: recipe.disciplines,
      rating: recipe.rating,
      parts: recipe.ingredients.map(([kind, part, count]) =>
        kind === "item" ? item(part, count * times, path) : currency(part, count * times),
      ),
    };
  }

  const root = item(itemId, quantity, []);
  const shopping = new Map<number, number>();
  const earn = new Map<number, number>();
  const currencies = new Map<number, { need: number; have: number }>();
  let vendorCoin = 0;
  const add = (totals: Map<number, number>, id: number, count: number) => totals.set(id, (totals.get(id) ?? 0) + count);
  (function collect(step: Step) {
    if (step.kind === "currency") {
      if (step.id === COIN) {
        vendorCoin += step.need;
        return;
      }
      const total = currencies.get(step.id) ?? { need: 0, have: 0 };
      currencies.set(step.id, { need: total.need + step.need, have: total.have + step.have });
    } else if (step.method === "buy") add(shopping, step.id, step.missing);
    else if (step.method === "earn") add(earn, step.id, step.missing);
    step.parts.forEach(collect);
  })(root);

  const list = [...shopping]
    .map(([id, count]) => ({ id, count, each: prices.get(id)! }))
    .sort((a, b) => b.count * b.each - a.count * a.each);
  return {
    root,
    progress: progressOf(root),
    cost: vendorCoin + list.reduce((sum, { count, each }) => sum + count * each, 0),
    vendorCoin,
    shopping: list,
    currencies: [...currencies].map(([id, total]) => ({ id, ...total })),
    earn: [...earn].map(([id, count]) => ({ id, count })),
  };
}

function progressOf(step: Step): number {
  const have = (step.need - step.missing) / step.need;
  // What a vendor charges in coin counts towards the cost, not towards what you've gathered.
  const parts = step.parts.filter((part) => part.kind === "item" || part.id !== COIN);
  if (!parts.length) return have;
  return have + (1 - have) * (parts.reduce((sum, part) => sum + progressOf(part), 0) / parts.length);
}

export function relatedItems(itemId: number, book: RecipeBook): Set<number> {
  const found = new Set([itemId]);
  for (const id of found) {
    for (const recipe of book.get(id) ?? []) {
      for (const [kind, part] of recipe.ingredients) if (kind === "item") found.add(part);
    }
  }
  return found;
}
