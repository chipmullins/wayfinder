import type { Goal } from "../generated/prisma/client.js";
import { makePlan, relatedItems, COIN, type Choices, type Option, type Plan, type Step } from "../goals/plan.js";
import { recipeBook } from "../goals/recipes.js";
import { lookup, lookupAll } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import { tradingPostPrices, type TradingPostPrice } from "../gw2/prices.js";
import type { Snapshots } from "../gw2/sync.js";
import type { Currency, Item, SnapshotKind } from "../gw2/types.js";
import { findHoldings, holdingKinds, itemView } from "./items.js";

export const goalKinds: SnapshotKind[] = [...holdingKinds, "wallet"];

interface Planned {
  goal: Goal;
  plan: Plan;
  items: Map<string, Item>;
  prices: Map<number, TradingPostPrice>;
  currencies: Map<number, Currency>;
  holdings: Map<number, Map<string, number>>;
}

async function planAll(goals: Goal[], snapshots: Snapshots): Promise<Planned[]> {
  const book = await recipeBook();
  const ids = new Set(goals.flatMap((goal) => [...relatedItems(goal.itemId, book)]));
  const [items, prices, allCurrencies] = await Promise.all([
    lookup("items", ids),
    tradingPostPrices(ids),
    lookupAll("currencies"),
  ]);
  const holdings = findHoldings(snapshots);
  const input = {
    book,
    stock: new Map(
      [...holdings].map(([id, places]) => [id, [...places.values()].reduce((sum, count) => sum + count, 0)]),
    ),
    wallet: new Map((snapshots.get("wallet") ?? []).map((entry) => [entry.id, entry.value])),
    prices: new Map([...prices].flatMap(([id, { sell }]) => (sell ? [[id, sell] as const] : []))),
  };
  const currencies = new Map(allCurrencies.map((currency) => [currency.id, currency]));
  return goals.map((goal) => ({
    goal,
    plan: makePlan(goal.itemId, goal.quantity, { ...input, choices: goal.choices as Choices }),
    items,
    prices,
    currencies,
    holdings,
  }));
}

const summary = ({ goal, plan, items }: Planned) => ({
  id: goal.id,
  item: itemView(goal.itemId, items.get(String(goal.itemId))),
  quantity: goal.quantity,
  progress: plan.progress,
  cost: plan.cost,
});

export const goalList = async (goals: Goal[], snapshots: Snapshots) => (await planAll(goals, snapshots)).map(summary);

export async function goalDetail(goal: Goal, snapshots: Snapshots) {
  const planned = (await planAll([goal], snapshots))[0]!;
  const { plan, items, prices, currencies, holdings } = planned;
  const coin = snapshots.get("wallet")?.find((entry) => entry.id === COIN)?.value ?? null;

  const itemOf = (id: number) => itemView(id, items.get(String(id)));
  const currencyOf = (id: number) => {
    const currency = currencies.get(id);
    return { id, name: currency?.name || `Currency ${id}`, icon: iconUrl(currency?.icon) };
  };

  // The same few items turn up again and again in a recipe tree, so send each one once.
  const used = new Map<number, ReturnType<typeof itemOf> & { places: { place: string; count: number }[] }>();
  const use = (id: number) => {
    if (!used.has(id))
      used.set(id, {
        ...itemOf(id),
        places: [...(holdings.get(id) ?? [])].map(([place, count]) => ({ place, count })),
      });
    return id;
  };

  const optionView = ({ key, recipe }: Option) => ({
    key,
    method: recipe?.source ?? "buy",
    count: recipe?.count ?? 1,
    // Only vendors get their price listed. A recipe's parts are in the plan itself.
    price:
      recipe?.source === "vendor"
        ? recipe.ingredients.map(([kind, id, count]) => ({
            name: kind === "item" ? itemOf(id).name : currencyOf(id).name,
            count,
            isCoin: kind === "currency" && id === COIN,
          }))
        : null,
  });

  interface StepView extends Omit<Step, "parts" | "options"> {
    name: string | null;
    icon: string | null;
    isCoin: boolean;
    each: number | null;
    options?: ReturnType<typeof optionView>[];
    parts: StepView[];
  }
  const stepView = ({ parts, options, ...step }: Step): StepView => {
    const currency = step.kind === "currency" ? currencyOf(step.id) : null;
    if (!currency) use(step.id);
    return {
      ...step,
      name: currency?.name ?? null,
      icon: currency?.icon ?? null,
      isCoin: Boolean(currency) && step.id === COIN,
      each: step.method === "buy" ? (prices.get(step.id)?.sell ?? null) : null,
      options: options?.map(optionView),
      parts: parts.map(stepView),
    };
  };

  return {
    ...summary(planned),
    coin,
    vendorCoin: plan.vendorCoin,
    buyInstead: prices.get(goal.itemId)?.sell ? prices.get(goal.itemId)!.sell! * goal.quantity : null,
    plan: stepView(plan.root),
    shopping: plan.shopping.map(({ id, count, each }) => ({ id: use(id), count, each })),
    currencies: plan.currencies.map(({ id, need, have }) => ({ ...currencyOf(id), need, have })),
    earn: plan.earn.map(({ id, count }) => ({ id: use(id), count })),
    items: [...used.values()],
  };
}
