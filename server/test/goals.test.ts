import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMockApi, FULL_KEY } from "../mock/server.js";
import { createApp } from "../src/app.js";
import { makePlan, relatedItems, type PlanInput, type Step } from "../src/goals/plan.js";
import { buildBook, loadRecipes, type Ingredient, type WikiRecipe } from "../src/goals/recipes.js";
import wikiRecipes from "../src/goals/wiki-recipes.json" with { type: "json" };
import { db } from "../src/lib/db.js";

const recipe = (
  output: number,
  ingredients: Ingredient[],
  count = 1,
  source: WikiRecipe["source"] = "forge",
): WikiRecipe => ({ source, output, count, ingredients });
const plan = (
  recipes: WikiRecipe[],
  given: Partial<Record<"stock" | "wallet" | "prices", [number, number][]>> = {},
  extra: { quantity?: number; choices?: PlanInput["choices"] } = {},
) =>
  makePlan(1, extra.quantity ?? 1, {
    book: buildBook([], recipes),
    stock: new Map(given.stock),
    wallet: new Map(given.wallet),
    prices: new Map(given.prices),
    choices: extra.choices,
  });
const part = (step: Step, id: number) => step.parts.find((p) => p.kind === "item" && p.id === id)!;

describe("planning", () => {
  it("only asks for what's missing", () => {
    const { shopping, cost, progress } = plan(
      [
        recipe(1, [
          ["item", 2, 10],
          ["item", 3, 4],
        ]),
      ],
      {
        stock: [
          [2, 6],
          [3, 9],
        ],
        prices: [
          [2, 50],
          [3, 5],
        ],
      },
    );
    expect(shopping).toEqual([{ id: 2, count: 4, each: 50 }]);
    expect(cost).toBe(200);
    expect(progress).toBeCloseTo(0.8);
  });
  it("doesn't count the same material twice", () => {
    const { shopping } = plan(
      [
        recipe(1, [
          ["item", 2, 1],
          ["item", 3, 1],
        ]),
        recipe(2, [["item", 9, 10]]),
        recipe(3, [["item", 9, 10]]),
      ],
      { stock: [[9, 12]], prices: [[9, 7]] },
    );
    expect(shopping).toEqual([{ id: 9, count: 8, each: 7 }]);
  });
  it("skips the parts of something you already have", () => {
    const { root, progress } = plan([recipe(1, [["item", 2, 1]]), recipe(2, [["item", 3, 100]])], { stock: [[2, 1]] });
    expect(part(root, 2)).toMatchObject({ method: "have", missing: 0, parts: [] });
    expect(progress).toBe(1);
  });
  it("doesn't use up a finished copy of the goal itself", () => {
    expect(plan([recipe(1, [["item", 2, 3]])], { stock: [[1, 1]], prices: [[2, 5]] }).cost).toBe(15);
  });
  it("picks the cheaper of buying and making", () => {
    const recipes = [
      recipe(1, [
        ["item", 2, 1],
        ["item", 4, 1],
      ]),
      recipe(2, [["item", 3, 2]]),
      recipe(4, [["item", 3, 2]]),
    ];
    const { root } = plan(recipes, {
      prices: [
        [2, 100],
        [3, 10],
        [4, 15],
      ],
    });
    expect(part(root, 2).method).toBe("forge");
    expect(part(root, 4).method).toBe("buy");
  });
  it("buys instead of making something out of things coin can't buy", () => {
    const { root } = plan([recipe(1, [["item", 2, 1]]), recipe(2, [["item", 3, 1]])], { prices: [[2, 9999]] });
    expect(part(root, 2).method).toBe("buy");
  });
  it("lets the player choose another way", () => {
    const recipes = [recipe(1, [["item", 2, 1]]), recipe(2, [["item", 3, 2]])];
    const given = {
      prices: [
        [2, 100],
        [3, 10],
      ] as [number, number][],
    };
    expect(part(plan(recipes, given).root, 2).options!.map((o) => o.key)).toHaveLength(2);
    expect(plan(recipes, given, { choices: { 2: "buy" } }).cost).toBe(100);
    expect(plan(recipes, given, { choices: { 2: "no longer exists" } }).cost).toBe(20);
  });
  it("suggests the vendor whose currency the player has", () => {
    const recipes = [
      recipe(1, [["item", 2, 10]]),
      recipe(2, [["currency", 3, 3]], 3, "vendor"),
      recipe(2, [["currency", 2, 2100]], 1, "vendor"),
    ];
    expect(plan(recipes).currencies).toEqual([{ id: 3, need: 12, have: 0 }]);
    expect(plan(recipes, { wallet: [[2, 50_000]] }).currencies).toEqual([{ id: 2, need: 21_000, have: 21_000 }]);
  });
  it("adds what vendors charge in coin to the cost", () => {
    const result = plan([recipe(1, [["item", 2, 100]]), recipe(2, [["currency", 1, 10_000]], 1, "vendor")]);
    expect(result).toMatchObject({ cost: 1_000_000, vendorCoin: 1_000_000, currencies: [], progress: 0 });
  });
  it("counts tries for recipes that can fail", () => {
    const { root } = plan([recipe(1, [["item", 2, 77]]), recipe(2, [["item", 3, 1]], 0.31)], { prices: [[3, 10]] });
    expect(part(root, 2)).toMatchObject({ times: 249, average: 0.31 });
  });
  it("uses what's left over from a batch", () => {
    const { shopping, root } = plan(
      [
        recipe(1, [
          ["item", 2, 3],
          ["item", 3, 1],
        ]),
        recipe(2, [["item", 9, 1]], 5),
        recipe(3, [["item", 2, 2]]),
      ],
      { prices: [[9, 10]] },
    );
    expect(shopping).toEqual([{ id: 9, count: 1, each: 10 }]);
    expect(part(part(root, 3), 2)).toMatchObject({ have: 0, spare: 2, missing: 0 });
  });
  it("gets out of recipes that go round in circles", () => {
    const { earn } = plan([
      recipe(1, [["item", 2, 1]]),
      recipe(2, [["item", 3, 1]], 1, "vendor"),
      recipe(3, [["item", 2, 1]], 1, "vendor"),
    ]);
    expect(earn).toEqual([{ id: 3, count: 1 }]);
  });
  it("plans for more than one", () => {
    expect(plan([recipe(1, [["item", 2, 3]])], { prices: [[2, 5]] }, { quantity: 4 }).cost).toBe(60);
  });
});

describe("recipes from the wiki", () => {
  const book = buildBook([], wikiRecipes as WikiRecipe[]);
  it("has Twilight", () => {
    const forge = book.get(30704)!.find((r) => r.source === "forge")!;
    expect(forge.ingredients.map(([, id]) => id).sort()).toEqual([19626, 19648, 19674, 29185]);
    expect(relatedItems(30704, book)).toContain(19675);
  });
  it("uses the average for Mystic Clovers", () => {
    expect(
      book
        .get(19675)!
        .filter((r) => r.source === "forge")
        .every((r) => r.count < 1),
    ).toBe(true);
  });
  it("has no broken entries", () => {
    for (const { count, ingredients, output } of wikiRecipes as WikiRecipe[]) {
      expect(
        output > 0 && count > 0 && ingredients.length > 0 && ingredients.every(([, id, n]) => id > 0 && n > 0),
      ).toBe(true);
    }
  });
});

describe("goals over the API", () => {
  const ORIGIN = "http://localhost:5173";
  const DAWNBRINGER = 219;
  let gw2: Server;
  let app: ReturnType<typeof createApp>;
  beforeAll(async () => {
    await db.gameData.deleteMany();
    await db.user.deleteMany();
    gw2 = createMockApi().app.listen(4199, "127.0.0.1");
    app = createApp();
    await loadRecipes();
  });
  afterAll(async () => {
    gw2.close();
    await db.$disconnect();
  });
  async function player(email: string) {
    const a = request.agent(app);
    a.set("Origin", ORIGIN);
    await a.post("/api/auth/signup").send({ email, displayName: "Ada", password: "correct horse battery" }).expect(201);
    const { body } = await a.post("/api/accounts").send({ key: FULL_KEY }).expect(201);
    return { a, base: `/api/accounts/${body.account.id}/goals` };
  }

  it("adds, plans, changes and removes a goal", async () => {
    const { a, base } = await player("goals@example.com");
    expect((await a.get(`${base}/items`)).body.items.map((i: { name: string }) => i.name)).toEqual(["Dawnbringer"]);
    expect((await a.get(`${base}/items?q=ingot`)).body.items[0].name).toBe("Dawnlit Ingot");

    const { id } = (await a.post(base).send({ itemId: DAWNBRINGER }).expect(201)).body;
    expect((await a.post(base).send({ itemId: DAWNBRINGER }).expect(201)).body.id).toBe(id);
    const goal = (await a.get(`${base}/${id}`).expect(200)).body;
    // 77 clovers needed and 38 in the bank, 500 ecto needed and 450 around, enough of both currencies.
    expect(goal.earn).toEqual([{ id: 102, count: 39 }]);
    expect(goal.shopping.find((s: { id: number }) => s.id === 101).count).toBe(50);
    expect(goal.currencies.map((c: { name: string; have: number }) => [c.name, c.have])).toEqual(
      expect.arrayContaining([
        ["Spirit Shard", 200],
        ["Unbound Magic", 20_000],
      ]),
    );
    expect(goal.items.find((i: { id: number }) => i.id === 101).places[0]).toEqual({ place: "Bank", count: 250 });

    await a.patch(`${base}/${id}`).send({ quantity: 2 }).expect(200);
    const [listed] = (await a.get(base)).body.goals;
    expect(listed.quantity).toBe(2);
    expect(listed.cost).toBeGreaterThan(goal.cost);
    await a.patch(`${base}/${id}`).send({ quantity: 0 }).expect(400);
    await a.delete(`${base}/${id}`).expect(200);
    expect((await a.get(base)).body.goals).toEqual([]);
  });
  it("turns down items without a recipe it can plan", async () => {
    const { a, base } = await player("norecipe@example.com");
    await a.post(base).send({ itemId: 110 }).expect(400);
    await a.post(base).send({ itemId: 113 }).expect(400); // needs guild storage
  });
  it("keeps goals private", async () => {
    const ada = await player("ada2@example.com");
    const { id } = (await ada.a.post(ada.base).send({ itemId: DAWNBRINGER })).body;
    const bob = await player("bob@example.com");
    await bob.a.get(`${bob.base}/${id}`).expect(404);
    await bob.a.get(`${ada.base}/${id}`).expect(404);
    await bob.a.delete(`${bob.base}/${id}`).expect(404);
  });
});
