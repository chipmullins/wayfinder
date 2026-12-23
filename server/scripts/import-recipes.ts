/**
 * The official API has no Mystic Forge recipes or vendor prices, so they come from the Guild Wars 2 Wiki.
 * This writes them to src/goals/wiki-recipes.json. Run it after a game update that adds legendaries:
 *
 *   npm run recipes:import -w server
 *
 * The running app never calls the wiki.
 */
import { writeFileSync } from "node:fs";
import type { Ingredient, WikiRecipe } from "../src/goals/recipes.js";

const GW2 = "https://api.guildwars2.com/v2";
const WIKI = "https://wiki.guildwars2.com/api.php";
const SCHEMA_VERSION = "2022-03-23T19:00:00.000Z";
const OUTPUT = new URL("../src/goals/wiki-recipes.json", import.meta.url);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, {
      headers: { "User-Agent": "mistlog-recipe-import", "X-Schema-Version": SCHEMA_VERSION },
    }).catch(() => null);
    if (res?.ok) return (await res.json()) as T;
    if (attempt === 5) throw new Error(`${url} answered with ${res?.status ?? "nothing"}`);
    await sleep(attempt * 3000);
  }
}

const chunks = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/* The game's API */

interface ApiItem {
  id: number;
  name: string;
  type: string;
}
interface ApiRecipe {
  id: number;
  output_item_id?: number;
  ingredients: { type: string; id: number; count: number }[];
}

async function fromApi<T>(kind: string, ids: number[]): Promise<T[]> {
  const found: T[] = [];
  for (const group of chunks(chunks(ids, 200), 4)) {
    const parts = await Promise.all(
      group.map((batch) => getJson<T[]>(`${GW2}/${kind}?v=${SCHEMA_VERSION}&ids=${batch.join()}`)),
    );
    found.push(...parts.flat());
  }
  return found;
}

const tradable = new Set(await getJson<number[]>(`${GW2}/commerce/prices`));
const items = new Map<number, ApiItem>();
async function loadItems(ids: Iterable<number>) {
  const missing = [...new Set(ids)].filter((id) => !items.has(id));
  if (missing.length) for (const item of await fromApi<ApiItem>("items", missing)) items.set(item.id, item);
}

/* The wiki. One request at a time, to go easy on it. */

type Value = number | string | { fulltext: string } | Record<string, { item: Value[] }>;
type Row = Record<string, Value[]>;

const wikiUrl = (params: Record<string, string>) => `${WIKI}?${new URLSearchParams({ format: "json", ...params })}`;

async function ask(query: string): Promise<Map<string, Row>> {
  const rows = new Map<string, Row>();
  for (let offset = 0; ;) {
    const page = await getJson<{
      query?: { results: Record<string, { printouts: Row }> };
      "query-continue-offset"?: number;
    }>(wikiUrl({ action: "ask", query: `${query}|limit=250|offset=${offset}` }));
    for (const [name, { printouts }] of Object.entries(page.query?.results ?? {})) rows.set(name, printouts);
    const next = page["query-continue-offset"];
    if (!next || next <= offset) return rows;
    offset = next;
  }
}

/** Wikitext by the title we asked for, following redirects. */
async function pages(titles: Iterable<string>): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const batch of chunks([...new Set(titles)], 50)) {
    type Alias = { from: string; to: string };
    const { query } = await getJson<{
      query: {
        normalized?: Alias[];
        redirects?: Alias[];
        pages: Record<string, { title: string; revisions?: { slots: { main: { "*": string } } }[] }>;
      };
    }>(
      wikiUrl({
        action: "query",
        prop: "revisions",
        rvprop: "content",
        rvslots: "main",
        redirects: "1",
        titles: batch.join("|"),
      }),
    );
    const alias = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map(({ from, to }) => [from, to]));
    const text = new Map(Object.values(query.pages).map((page) => [page.title, page.revisions?.[0]?.slots.main["*"]]));
    for (const title of batch) {
      let target = title;
      for (let hops = 0; alias.has(target) && hops < 3; hops++) target = alias.get(target)!;
      const found = text.get(target);
      if (found) result.set(title, found);
    }
  }
  return result;
}

const pageIds = (wikitext: string) =>
  (wikitext.match(/^\s*\|\s*id\s*=\s*([\d ,;]+)/m)?.[1] ?? "").split(/\D+/).filter(Boolean).map(Number);

interface NamedRecipe {
  quantity: number;
  ingredients: { name: string; id: number | null; count: number }[];
}

/** Reads the Mystic Forge recipes off a page the wiki's own index has missed. */
function parseRecipes(wikitext: string): NamedRecipe[] {
  return [...wikitext.matchAll(/\{\{\s*recipe\s*\n([\s\S]*?)\n\s*\}\}/gi)].flatMap(([, body]) => {
    const field = (name: string) =>
      body!.match(new RegExp(`^\\s*\\|\\s*${name}\\s*=\\s*(.*)$`, "im"))?.[1]?.trim() ?? "";
    if (!/^mystic/i.test(field("source")) || /motion$/i.test(field("type")) || /historical/i.test(field("status")))
      return [];
    const ingredients = [1, 2, 3, 4].flatMap((n) => {
      const [, count, name] = field(`ingredient${n}`).match(/^([\d,]+)\s+(.+)$/) ?? [];
      return name ? [{ name, id: null, count: Number(count!.replace(",", "")) }] : [];
    });
    return [{ quantity: Number(field("quantity") || 1), ingredients }];
  });
}

const text = (value: Value | undefined) =>
  typeof value === "object" ? (value as { fulltext: string }).fulltext : String(value ?? "");
const part = (value: Value, name: string) => (value as Record<string, { item: Value[] }>)[name]?.item[0];

/* Putting it together */

const currencies = new Map(
  (await getJson<{ id: number; name: string }[]>(`${GW2}/currencies?ids=all`)).map((c) => [c.name.toLowerCase(), c.id]),
);
const legendaries = await getJson<number[]>(`${GW2}/legendaryarmory`);
const crafted = new Map(
  (await fromApi<ApiRecipe>("recipes", await getJson<number[]>(`${GW2}/recipes`)))
    .filter((recipe) => recipe.output_item_id)
    .map((recipe) => [recipe.output_item_id!, recipe]),
);

/** Names the wiki uses for something else, or for several items at once. */
const idByName = new Map<string, number>();
const unresolved = new Set<string>();

const forged = new Map<number, NamedRecipe[]>();
const unindexed: [string, NamedRecipe][] = [];
const withoutIngredients: number[] = [];
for (const [subject, row] of await ask(
  "[[Has recipe source::Mystic forge]]|?Has output game id#|?Has output quantity#|?Has recipe type|?Has ingredient with id",
)) {
  // Promotions turn cheap materials into better ones. You can buy the result, so they'd only add noise.
  if (/motion$/i.test(text(row["Has recipe type"]?.[0]))) continue;
  const recipe: NamedRecipe = {
    quantity: Number(row["Has output quantity"]?.[0] ?? 1),
    ingredients: (row["Has ingredient with id"] ?? []).map((ingredient) => ({
      name: text(part(ingredient, "Has ingredient name")),
      id: Number(part(ingredient, "Has ingredient id")) || null,
      count: Number(part(ingredient, "Has ingredient quantity")),
    })),
  };
  const output = Number(row["Has output game id"]?.[0]);
  // The index sometimes loses the ingredients. Those pages get read directly further down.
  if (output && recipe.ingredients.some((ingredient) => ingredient.id === output)) continue; // makes more of what you already have
  if (output && !recipe.ingredients.length) withoutIngredients.push(output);
  else if (output) forged.set(output, [...(forged.get(output) ?? []), recipe]);
  else unindexed.push([subject.split("#")[0]!, recipe]);
}
const unindexedPages = await pages(unindexed.map(([title]) => title));
for (const [title, recipe] of unindexed) {
  for (const id of pageIds(unindexedPages.get(title) ?? "")) forged.set(id, [...(forged.get(id) ?? []), recipe]);
}

async function resolveNames(recipes: NamedRecipe[]) {
  const loose = recipes.flatMap((recipe) => recipe.ingredients).filter((ingredient) => !ingredient.id);
  const wanted = loose
    .map((ingredient) => ingredient.name)
    .filter((name) => !idByName.has(name) && !unresolved.has(name));
  for (const [name, wikitext] of await pages(wanted)) {
    const id = pageIds(wikitext)[0];
    if (id) idByName.set(name, id);
  }
  for (const name of wanted) if (!idByName.has(name)) unresolved.add(name);
  for (const ingredient of loose) ingredient.id = idByName.get(ingredient.name) ?? null;
}
await resolveNames([...forged.values()].flat());

/** What vendors ask for an item, with the most common price first. */
const offers = new Map<number, { count: number; quantity: number; cost: { name: string; count: number }[] }[]>();
async function loadOffers(ids: number[]) {
  const byName = new Map(ids.map((id) => [items.get(id)!.name, id]));
  for (const batch of chunks(
    [...byName.keys()].filter((name) => !/[|[\]{}]/.test(name)),
    10,
  )) {
    const rows = await ask(
      `[[Sells item::${batch.join("||")}]]|?Sells item|?Has item quantity#|?Has item cost|?Is historical|?Has availability`,
    );
    for (const row of rows.values()) {
      const id = byName.get(text(row["Sells item"]?.[0]));
      if (!id || row["Is historical"]?.[0] === "t" || text(row["Has availability"]?.[0]) !== "Current") continue;
      const cost = (row["Has item cost"] ?? []).map((c) => ({
        name: text(part(c, "Has item currency")),
        count: Number(text(part(c, "Has item value")).replace(/,/g, "")),
      }));
      if (!cost.length || cost.some((c) => !c.name || !(c.count > 0))) continue;
      const quantity = Number(row["Has item quantity"]?.[0] ?? 1);
      const known = offers.get(id) ?? [];
      const same = known.find(
        (offer) => offer.quantity === quantity && JSON.stringify(offer.cost) === JSON.stringify(cost),
      );
      if (same) same.count++;
      else known.push({ count: 1, quantity, cost });
      offers.set(
        id,
        known.sort((a, b) => b.count - a.count),
      );
    }
  }
}

/* Walk down from every legendary. Wherever the trail ends, look for a recipe the index missed. Anything you can't buy from other players might have a vendor. */

const seen = new Set<number>();
let frontier = [
  ...legendaries,
  ...withoutIngredients,
  ...[...forged.values()].flat().flatMap((r) => r.ingredients.flatMap((i) => i.id ?? [])),
];
while (frontier.length) {
  const fresh = [...new Set(frontier)].filter((id) => !seen.has(id));
  fresh.forEach((id) => seen.add(id));
  await loadItems(fresh);

  const ends = fresh.filter((id) => items.has(id) && !forged.has(id) && !crafted.has(id));
  const found = await pages(ends.map((id) => items.get(id)!.name));
  for (const id of ends) {
    const { name } = items.get(id)!;
    const recipes = parseRecipes(found.get(name) ?? "").filter(
      (recipe) => !recipe.ingredients.some((ingredient) => ingredient.name === name),
    );
    if (!recipes.length) continue;
    await resolveNames(recipes);
    forged.set(id, recipes);
  }
  const untradable = fresh.filter((id) => items.has(id) && !tradable.has(id));
  await loadOffers(untradable);
  const costs: NamedRecipe[] = untradable.flatMap((id) =>
    (offers.get(id) ?? []).map((o) => ({
      quantity: 1,
      ingredients: o.cost.filter((c) => !currencies.has(c.name.toLowerCase())).map((c) => ({ ...c, id: null })),
    })),
  );
  await resolveNames(costs);

  frontier = [
    ...fresh.flatMap((id) => (forged.get(id) ?? []).flatMap((r) => r.ingredients.flatMap((i) => i.id ?? []))),
    ...fresh.flatMap((id) => (crafted.get(id)?.ingredients ?? []).filter((i) => i.type === "Item").map((i) => i.id)),
    ...costs.flatMap((r) => r.ingredients.flatMap((i) => i.id ?? [])),
  ];
}

const MYSTIC_CLOVER = 19675;
const MAX_OFFERS = 15;

/** Adds up repeats and puts them in a fixed order, so the same recipe always looks the same. */
function tidy(ingredients: Ingredient[]): Ingredient[] {
  const totals = new Map<string, Ingredient>();
  for (const [kind, id, count] of ingredients)
    totals.set(`${kind}${id}`, [kind, id, count + (totals.get(`${kind}${id}`)?.[2] ?? 0)]);
  return [...totals.values()].sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]);
}

const result: WikiRecipe[] = [];
const written = new Set<string>();
function write(recipe: WikiRecipe): boolean {
  const key = JSON.stringify(recipe);
  if (written.has(key) || recipe.ingredients.some(([kind, id]) => kind === "item" && id === recipe.output))
    return false;
  written.add(key);
  result.push(recipe);
  return true;
}

for (const [output, recipes] of forged) {
  for (const { quantity, ingredients } of recipes) {
    if (!ingredients.length || ingredients.some((i) => !i.id || !i.count)) continue;
    // Clovers are a gamble. The wiki lists the lucky result and the average, and only the average helps with planning.
    if (output === MYSTIC_CLOVER && quantity >= 1) continue;
    write({
      source: "forge",
      output,
      count: quantity,
      ingredients: tidy(ingredients.map((i) => ["item", i.id!, i.count])),
    });
  }
}
for (const [output, list] of offers) {
  const priced = list.flatMap(({ quantity, cost }) => {
    const ingredients = cost.map(({ name, count }): Ingredient | null => {
      const currency = currencies.get(name.toLowerCase());
      if (currency) return ["currency", currency, count];
      const item = idByName.get(name);
      return item ? ["item", item, count] : null;
    });
    return ingredients.every((i) => i !== null) ? [{ quantity, ingredients: tidy(ingredients) }] : [];
  });
  // Trades for other items are mostly ways to get rid of leftovers, so they only count when nobody takes plain currency.
  // What's inside a container is a reward for playing, whoever hands it over.
  const plain = priced.filter((offer) => offer.ingredients.every(([kind]) => kind === "currency"));
  const useful = plain.length
    ? plain
    : priced.filter(
        (offer) =>
          !offer.ingredients.every(
            ([kind, id]) => kind === "item" && /^(Container|Consumable|Gizmo)$/.test(items.get(id)?.type ?? ""),
          ),
      );
  const rates = new Set<string>();
  for (const { quantity, ingredients } of useful) {
    // Five for five times the price is the same offer.
    const rate = JSON.stringify(ingredients.map(([kind, id, count]) => [kind, id, count / quantity]));
    if (rates.size === MAX_OFFERS || rates.has(rate)) continue;
    if (write({ source: "vendor", output, count: quantity, ingredients })) rates.add(rate);
  }
}
// Sorting is stable, so each item's vendor prices stay in order.
result.sort((a, b) => a.output - b.output || a.source.localeCompare(b.source));
writeFileSync(OUTPUT, `[\n${result.map((recipe) => JSON.stringify(recipe)).join(",\n")}\n]\n`);

const sources = new Set(result.map((r) => r.output));
console.log(`${result.length} recipes written.`);
console.log("Names that match no single item:", [...unresolved].sort().join("; "));
console.log(
  "Legendaries with no recipe:",
  legendaries
    .filter((id) => !sources.has(id) && !crafted.has(id))
    .map((id) => `${items.get(id)?.name} (${id})`)
    .join("; "),
);
