import { lookup, lookupAll } from "../gw2/gamedata.js";
import type { Recipe as ApiRecipe } from "../gw2/types.js";
import wikiRecipes from "./wiki-recipes.json" with { type: "json" };

export type Ingredient = [kind: "item" | "currency", id: number, count: number];

/** Mystic Forge recipes and vendor prices, collected from the wiki by scripts/import-recipes.ts. */
export interface WikiRecipe {
  source: "forge" | "vendor";
  output: number;
  /** Below 1 for a gamble: the average you get from one try. */
  count: number;
  ingredients: Ingredient[];
}

export interface Recipe extends Omit<WikiRecipe, "source"> {
  source: WikiRecipe["source"] | "craft";
  disciplines?: string[];
  rating?: number;
}

/** Every known way to make or buy an item from a vendor, by item id. */
export type RecipeBook = Map<number, Recipe[]>;

export function buildBook(apiRecipes: ApiRecipe[], fromWiki: WikiRecipe[]): RecipeBook {
  const crafted = apiRecipes.flatMap((recipe): Recipe[] => {
    // Guild storage isn't something we can see, so skip recipes that draw on it.
    if (!recipe.output_item_id || recipe.ingredients.some((i) => i.type !== "Item" && i.type !== "Currency")) return [];
    return [
      {
        source: "craft",
        output: recipe.output_item_id,
        count: recipe.output_item_count,
        ingredients: recipe.ingredients.map((i) => [i.type === "Item" ? "item" : "currency", i.id, i.count]),
        disciplines: recipe.disciplines,
        rating: recipe.min_rating,
      },
    ];
  });
  return Map.groupBy([...crafted, ...fromWiki], (recipe) => recipe.output);
}

const RELOAD_EVERY = 6 * 60 * 60_000;
const RETRY_EVERY = 60_000;
let loaded: { book: Promise<RecipeBook>; until: number } | null = null;

export function recipeBook(): Promise<RecipeBook> {
  if (!loaded || loaded.until < Date.now()) {
    const entry = { until: Date.now() + RELOAD_EVERY, book: Promise.resolve<RecipeBook>(new Map()) };
    entry.book = lookupAll("recipes").then((recipes) => {
      // The API was probably down, so ask again soon.
      if (!recipes.length) entry.until = Date.now() + RETRY_EVERY;
      return buildBook(recipes, wikiRecipes as WikiRecipe[]);
    });
    entry.book.catch(() => {
      if (loaded === entry) loaded = null;
    });
    loaded = entry;
  }
  return loaded.book;
}

/** Searching goes by name, so every item a recipe makes has to be in the database. The first time takes a minute or so. */
export async function loadRecipes(): Promise<void> {
  await lookup("items", (await recipeBook()).keys());
}
