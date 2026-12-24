import type { Server } from "node:http";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { accountData } from "../mock/data.js";
import { createMockApi, FULL_KEY, LIMITED_KEY, UNKNOWN_KEY } from "../mock/server.js";
import { createApp } from "../src/app.js";
import { gw2GetPages } from "../src/gw2/client.js";
import { tradingPostPrices } from "../src/gw2/prices.js";
import { syncAccount } from "../src/gw2/sync.js";
import { db } from "../src/lib/db.js";

const ORIGIN = "http://localhost:5173";
const mock = createMockApi();
let gw2: Server;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  await db.gameData.deleteMany(); // cached by earlier runs
  gw2 = mock.app.listen(4199, "127.0.0.1");
});
afterAll(async () => {
  gw2.close();
  await db.$disconnect();
});
beforeEach(async () => {
  mock.broken.clear();
  await db.user.deleteMany();
  app = createApp(); // fresh rate limits
});

const agent = () => {
  const a = request.agent(app);
  a.set("Origin", ORIGIN);
  return a;
};
async function player(email = "ada@example.com") {
  const a = agent();
  await a.post("/api/auth/signup").send({ email, displayName: "Ada", password: "correct horse battery" }).expect(201);
  return a;
}
async function connected(key = FULL_KEY, email?: string) {
  const a = await player(email);
  const res = await a.post("/api/accounts").send({ key }).expect(201);
  return { a, id: res.body.account.id as string };
}

describe("accounts and sessions", () => {
  it("signs up, signs out and signs back in", async () => {
    const a = await player("Ada@Example.com");
    expect((await a.get("/api/auth/me")).body.user).toMatchObject({ email: "ada@example.com", displayName: "Ada" });
    await a.post("/api/auth/signout").expect(200);
    expect((await a.get("/api/auth/me")).body.user).toBeNull();
    await a.post("/api/auth/signin").send({ email: "ada@example.com", password: "nope" }).expect(401);
    await a.post("/api/auth/signin").send({ email: "ada@example.com", password: "correct horse battery" }).expect(200);
  });
  it("stores neither the password nor the session token", async () => {
    const res = await agent()
      .post("/api/auth/signup")
      .send({ email: "a@example.com", displayName: "A", password: "correct horse battery" });
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(JSON.stringify(res.body)).not.toContain("argon2");
    const token = cookie.match(/wayfinder=([^;]+)/)![1]!;
    expect((await db.session.findFirstOrThrow()).id).not.toBe(token);
    expect((await db.user.findFirstOrThrow()).passwordHash).toMatch(/^\$argon2id\$/);
  });
  it("rejects weak passwords and used emails", async () => {
    await agent()
      .post("/api/auth/signup")
      .send({ email: "a@example.com", displayName: "A", password: "short" })
      .expect(400);
    await player();
    await agent()
      .post("/api/auth/signup")
      .send({ email: "ada@example.com", displayName: "B", password: "correct horse battery" })
      .expect(409);
  });
  it("blocks changes from other sites", async () => {
    const a = await player();
    await a.post("/api/auth/signout").set("Origin", "https://evil.example").expect(403);
    await request(app).post("/api/auth/signin").send({}).expect(403);
  });
  it("limits password guessing", async () => {
    const a = agent();
    for (let i = 0; i < 20; i++) await a.post("/api/auth/signin").send({ email: "x@example.com", password: "" });
    await a.post("/api/auth/signin").send({ email: "x@example.com", password: "guess" }).expect(429);
  });
  it("signs out other devices when the password changes", async () => {
    const a = await player();
    const b = agent();
    await b.post("/api/auth/signin").send({ email: "ada@example.com", password: "correct horse battery" }).expect(200);
    await a
      .post("/api/auth/password")
      .send({ currentPassword: "correct horse battery", newPassword: "a whole new phrase" })
      .expect(200);
    expect((await a.get("/api/auth/me")).body.user).not.toBeNull();
    expect((await b.get("/api/auth/me")).body.user).toBeNull();
  });
  it("deletes an account and everything in it", async () => {
    const { a } = await connected();
    await a.delete("/api/auth/me").send({ password: "wrong" }).expect(403);
    await a.delete("/api/auth/me").send({ password: "correct horse battery" }).expect(200);
    expect(await db.snapshot.count()).toBe(0);
    expect(await db.gw2Account.count()).toBe(0);
  });
});

describe("connecting a GW2 account", () => {
  it("encrypts the key and never sends it back", async () => {
    const { a, id } = await connected();
    const row = await db.gw2Account.findUniqueOrThrow({ where: { id } });
    expect(row.encryptedKey).not.toContain(FULL_KEY);
    expect(JSON.stringify((await a.get("/api/accounts")).body)).not.toMatch(/AAAAAAAA|encryptedKey/);
  });
  it("refuses bad keys", async () => {
    const a = await player();
    await a.post("/api/accounts").send({ key: "hello" }).expect(400);
    const res = await a.post("/api/accounts").send({ key: UNKNOWN_KEY }).expect(400);
    expect(res.body.error).toMatch(/didn't accept/);
  });
  it("replaces the key when the same account is connected again", async () => {
    const { a, id } = await connected(LIMITED_KEY);
    const res = await a.post("/api/accounts").send({ key: FULL_KEY }).expect(200);
    expect(res.body.account.id).toBe(id);
    expect(res.body.account.permissions).toContain("progression");
  });
  it("keeps players out of each other's data", async () => {
    const { id } = await connected();
    const other = await player("eve@example.com");
    for (const page of [
      "overview",
      "characters",
      "storage",
      "wallet",
      "dailies",
      "weeklies",
      "achievements",
      "items/101",
      "search?q=ore",
      "value",
      "trading-post",
    ]) {
      await other.get(`/api/accounts/${id}/${page}`).expect(404);
    }
    await other.post(`/api/accounts/${id}/sync`).expect(404);
    await other.delete(`/api/accounts/${id}`).expect(404);
    await request(app).get(`/api/accounts/${id}/overview`).expect(401);
  });
});

describe("player data", () => {
  it("builds the overview", async () => {
    const { a, id } = await connected();
    const { body } = await a.get(`/api/accounts/${id}/overview`).expect(200);
    expect(body.stats).toMatchObject({ masteryPoints: 258, fractalLevel: 100, wvwRank: 1284 });
    // 5200 from dailies, then 12 + 10 + 2 + 7 + 0 + 5 + 10 + 50 from achievements
    expect(body.stats.achievementPoints).toBe(5296);
    expect(body.characters[0]).toMatchObject({ name: "Aurelia Dawnmere", specialization: "Firebrand" });
    expect(body.near[0].name).toBe("World Explorer");
    expect(body.near.every((n: { status: string }) => n.status === "progress")).toBe(true);
  });
  it("shows a character's gear, build and bags", async () => {
    const { a, id } = await connected();
    const { body } = await a
      .get(`/api/accounts/${id}/characters/${encodeURIComponent("Aurelia Dawnmere")}`)
      .expect(200);
    expect(body.character.guild).toBe("[DAWN] Dawnwatch");
    expect(body.character.equipment[0].items[0]).toMatchObject({
      slot: "Helm",
      stats: "Harrier's",
      upgrades: [{ name: "Superior Rune of the Monk", worn: 6 }],
    });
    expect(body.character.equipment[0].items[0].details).toMatchObject({
      attributes: [
        { name: "Defense", value: "127" },
        { name: "Healing Power", value: "+63" },
        { name: "Power", value: "+45" },
        { name: "Concentration", value: "+45" },
      ],
      notes: ["Heavy armor", "Account bound"],
    });
    const ring = body.character.equipment[0].items.find((i: { slot: string }) => i.slot === "Ring");
    expect(ring.upgrades).toMatchObject([
      { name: "+9 Agony Infusion", count: 3, details: { effects: ["+9 Agony Resistance"], attributes: [] } },
    ]);
    // Trait 401 is picked in this build and shortens the recharge. Trait 499 isn't, so its line stays out.
    expect(body.character.builds[0].skills[0]).toMatchObject({ kind: "Heal skill" });
    expect(
      body.character.builds[0].skills[0].facts.map((f: { text: string; value: string }) => `${f.text}: ${f.value}`),
    ).toEqual(["Recharge: 24s", "Number of Targets: 5", "3× Might: 10s", "Damage (2 hits): 1.5× power"]);
    expect(body.character.builds[0].specializations[2]).toMatchObject({ name: "Firebrand", elite: true });
    expect(body.character.bags[0].slots).toHaveLength(20);
    await a.get(`/api/accounts/${id}/characters/Nobody`).expect(404);
  });
  it("shows storage, and where an item is kept", async () => {
    const { a, id } = await connected();
    const storage = (await a.get(`/api/accounts/${id}/storage`).expect(200)).body;
    expect(storage.bank).toHaveLength(60);
    expect(storage.materials[0].name).toBe("Basic Crafting Materials");
    const item = (await a.get(`/api/accounts/${id}/items/101`).expect(200)).body;
    expect(item.total).toBe(250 + 5 * 40);
    expect(item.price).toEqual({ buy: 2121, sell: 2424 });
    await a.get(`/api/accounts/${id}/items/999999`).expect(404);
  });
  it("shows wallet, dailies and achievements", async () => {
    const { a, id } = await connected();
    const wallet = (await a.get(`/api/accounts/${id}/wallet`)).body;
    expect(wallet.currencies[0]).toMatchObject({ name: "Coin", isCoin: true, amount: 12_843_312 });
    const daily = (await a.get(`/api/accounts/${id}/dailies`)).body;
    expect(daily.vault.daily).toMatchObject({ current: true, done: 1, needed: 4 });
    expect(daily.worldBosses.filter((b: { done: boolean }) => b.done).map((b: { name: string }) => b.name)).toEqual([
      "Shadow Behemoth",
      "Tequatl the Sunless",
    ]);
    const all = (await a.get(`/api/accounts/${id}/achievements`)).body;
    expect(all.groups[0].categories[0]).toMatchObject({ name: "Explorer", done: 1, total: 4 });
    const category = (await a.get(`/api/accounts/${id}/achievements/categories/11`)).body;
    expect(category.achievements.map((x: { status: string }) => x.status)).toEqual([
      "progress",
      "done",
      "progress",
      "locked",
    ]);
    const collections = (await a.get(`/api/accounts/${id}/achievements/categories/13`)).body;
    expect(collections.achievements[1].steps.at(-1)).toEqual({ text: "Moldy Bread", done: false });
  });
  it("shows raid clears and today's dungeon paths", async () => {
    const { a, id } = await connected();
    const { body } = await a.get(`/api/accounts/${id}/weeklies`).expect(200);
    expect(body.raids[0]).toMatchObject({
      name: "Spirit Vale",
      encounters: [{ name: "Vale Guardian", done: true }, { name: "Spirit Woods", done: false }, {}, {}],
    });
    const today = body.dungeons.days.findIndex((d: { today: boolean }) => d.today);
    expect(body.dungeons.days.map((d: { known: boolean }) => d.known)).toEqual(
      Array.from({ length: 7 }, (_, i) => i === today),
    );
    expect(body.dungeons.frequenter).toEqual({ current: 3, max: 8, paths: ["hodgins", "detha", "asura"] });
    const [story, hodgins] = body.dungeons.list[0].paths;
    expect(story).toMatchObject({ name: "Story", done: Array(7).fill(false) });
    expect(hodgins.done[today]).toBe(true);
  });
  it("doesn't count last week's raids, or paths from before the player logged in", async () => {
    const { a, id } = await connected();
    const account = await db.gw2Account.findUniqueOrThrow({ where: { id } });
    await db.dungeonDay.deleteMany();
    const body = accountData["/v2/account"]!.body;
    accountData["/v2/account"]!.body = () => ({
      ...(body() as object),
      last_modified: new Date(Date.now() - 8 * 86_400_000).toISOString(),
    });
    try {
      await syncAccount(account);
    } finally {
      accountData["/v2/account"]!.body = body;
    }
    expect(await db.dungeonDay.findMany()).toMatchObject([{ paths: [] }]);
    const weeklies = (await a.get(`/api/accounts/${id}/weeklies`)).body;
    expect(weeklies.raids[0].encounters.some((e: { done: boolean }) => e.done)).toBe(false);
  });
  it("says when a key can't read raids", async () => {
    const { a, id } = await connected(LIMITED_KEY);
    const { body } = await a.get(`/api/accounts/${id}/weeklies`);
    expect(body).toMatchObject({ raids: null, dungeons: { frequenter: null } });
    expect(body.problem).toContain('"progression"');
    expect(await db.dungeonDay.count()).toBe(0);
  });
  it("adds up what the account is worth", async () => {
    const { a, id } = await connected();
    const { body } = await a.get(`/api/accounts/${id}/value`).expect(200);
    const part = (name: string) => body.parts.find((p: { name: string }) => p.name === name)?.worth;
    expect(part("Coin")).toEqual({ now: 12_843_312, listed: 12_843_312 });
    // 184,250 in coin, 20 vials and 5 globs, sold after fees
    expect(part("Trading Post pickup").now).toBe(184_250 + (45_780 - 2289 - 4578) + (10_605 - 530 - 1061));
    expect(part("Buy orders").now).toBe(150 * 2121 + 10 * 2000);
    expect(part("Items you're selling").now).toBe(34_650 + 486_000);
    expect(part("Aurelia Dawnmere").now).toBeGreaterThan(0);
    expect(body.total.now).toBe(
      body.parts.reduce((sum: number, p: { worth: { now: number } }) => sum + p.worth.now, 0),
    );
    expect(body.total.listed).toBeGreaterThan(body.total.now);
  });
  it("suggests what to sell, salvage and keep", async () => {
    const { a, id } = await connected();
    const { suggestions } = (await a.get(`/api/accounts/${id}/value`).expect(200)).body;
    const names = (group: string) => suggestions[group].rows.map((r: { item: { name: string } }) => r.item.name);
    expect(names("sell")).toContain("Brightsteel Hammer");
    expect(names("sell")).toContain("Moldy Bread");
    expect(names("salvage")).toEqual(expect.arrayContaining(["Dawnlit Greatsword", "Mistwoven Mantle"]));
    expect(names("keep")).toEqual(expect.arrayContaining(["Gift of Exploration", "Omnomberry Bar", "Mithril Ore"]));
    // 1,860 ore, less the stack that's kept
    expect(suggestions.sell.rows.find((r: { item: { name: string } }) => r.item.name === "Mithril Ore").count).toBe(
      1610,
    );
  });
  it("shows orders, pickups and finished trades", async () => {
    const { a, id } = await connected();
    const { body } = await a.get(`/api/accounts/${id}/trading-post`).expect(200);
    expect(body.delivery).toMatchObject({
      coins: 184_250,
      items: [{ name: "Vial of Powerful Blood", count: 20 }, { count: 5 }],
    });
    // Two orders for ecto at the same price show as one.
    expect(body.buying.orders.map((o: { quantity: number; beaten: boolean }) => [o.quantity, o.beaten])).toEqual([
      [150, false],
      [10, true],
    ]);
    expect(body.selling.orders.map((o: { beaten: boolean }) => o.beaten)).toEqual([false, true]);
    expect(body.history.map((h: { side: string }) => h.side)).toEqual(["sold", "bought", "bought", "sold"]);
  });
  it("still values the account without the tradingpost permission", async () => {
    const { a, id } = await connected(LIMITED_KEY);
    expect((await a.get(`/api/accounts/${id}/trading-post`)).body).toMatchObject({
      synced: false,
      problem: expect.stringContaining('"tradingpost"'),
    });
    expect((await a.get(`/api/accounts/${id}/value`)).body.total.now).toBe(12_843_312);
  });
  it("reads every page of a long list", async () => {
    const orders = Array.from({ length: 450 }, (_, i) => i);
    accountData["/v2/test/pages"] = { body: () => orders };
    expect(await gw2GetPages("/v2/test/pages", { key: FULL_KEY })).toEqual(orders);
    delete accountData["/v2/test/pages"];
  });
  it("finds items and achievements by name", async () => {
    const { a, id } = await connected();
    await a.get(`/api/accounts/${id}/overview`);
    expect((await a.get(`/api/accounts/${id}/search?q=ecto`)).body.items[0].name).toBe("Glob of Ectoplasm");
    expect((await a.get(`/api/accounts/${id}/search?q=gourmet`)).body.achievements[0].id).toBe(1007);
    expect((await a.get(`/api/accounts/${id}/search?q=%25%25`)).body.achievements).toEqual([]);
  });
  it("says which permission is missing", async () => {
    const { a, id } = await connected(LIMITED_KEY);
    expect((await a.get(`/api/accounts/${id}/characters`)).body.problem).toContain('"characters"');
    expect((await a.get(`/api/accounts/${id}/wallet`)).body.currencies.length).toBeGreaterThan(0);
  });
  it("keeps the last good data when the API goes down", async () => {
    const { a, id } = await connected();
    mock.broken.add("/v2/account/wallet");
    await syncAccount(await db.gw2Account.findUniqueOrThrow({ where: { id } }));
    const { body } = await a.get(`/api/accounts/${id}/wallet`);
    expect(body.problem).toMatch(/older data/);
    expect(body.currencies.length).toBeGreaterThan(0);
  });
  it("unticks yesterday's bosses after the reset", async () => {
    const { a, id } = await connected();
    await db.snapshot.updateMany({
      where: { gw2AccountId: id },
      data: { fetchedAt: new Date(Date.now() - 86_400_000) },
    });
    const { body } = await a.get(`/api/accounts/${id}/dailies`);
    expect(body.worldBosses.some((b: { done: boolean }) => b.done)).toBe(false);
    expect(body.vault.daily.current).toBe(false);
  });
  it("doesn't ask the API twice for the same game data", async () => {
    const { a, id } = await connected();
    await a.get(`/api/accounts/${id}/storage`);
    mock.requests.length = 0;
    await a.get(`/api/accounts/${id}/storage`);
    expect(mock.requests).toEqual([]);
  });
  it("refreshes prices after 5 minutes, but not for items that can't be traded", async () => {
    await tradingPostPrices([107, 110]);
    const age = (ms: number) =>
      db.gameData.updateMany({ where: { kind: "commerce/prices" }, data: { fetchedAt: new Date(Date.now() - ms) } });
    mock.requests.length = 0;
    await age(4 * 60_000);
    await tradingPostPrices([107, 110]);
    expect(mock.requests).toEqual([]);
    await age(6 * 60_000);
    await tradingPostPrices([110]);
    expect(mock.requests).toEqual([]);
    expect(await tradingPostPrices([107, 110])).toEqual(new Map([[107, { buy: 2247, sell: 2568 }]]));
    expect(mock.requests).toEqual(["/v2/commerce/prices"]);
  });
  it("won't resync more than once a minute", async () => {
    const { a, id } = await connected();
    mock.requests.length = 0;
    await a.post(`/api/accounts/${id}/sync`).expect(200);
    expect(mock.requests).toEqual([]);
  });
});

describe("tracking", () => {
  it("shows the timer to everyone but only saves for players", async () => {
    expect((await request(app).get("/api/events").expect(200)).body.events.length).toBeGreaterThan(50);
    await agent().put("/api/events/tequatl/tracked").send({ tracked: true }).expect(401);
    const a = await player();
    await a.put("/api/events/tequatl/tracked").send({ tracked: true }).expect(200);
    await a.put("/api/events/tequatl/tracked").send({ tracked: true }).expect(200);
    await a.put("/api/events/nothing/tracked").send({ tracked: true }).expect(404);
    expect((await a.get("/api/events")).body.tracked).toEqual(["tequatl"]);
  });
  it("tracks achievements", async () => {
    const { a, id } = await connected();
    await a.put("/api/achievements/1007/tracked").send({ tracked: true }).expect(200);
    const { body } = await a.get(`/api/accounts/${id}/achievements/tracked`);
    expect(body.achievements).toMatchObject([{ id: 1007, tracked: true }]);
  });
});

describe("icons", () => {
  it("downloads an icon once, then serves its own copy", async () => {
    const path = `/icons/${"0".repeat(38)}65/101.png`;
    mock.requests.length = 0;
    const res = await request(app).get(path).expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toMatch(/immutable/);
    await request(app).get(path).expect(200);
    expect(mock.requests).toHaveLength(1);
  });
  it("refuses anything that isn't an icon address", async () => {
    await request(app).get("/icons/..%2F..%2Fetc/passwd").expect(404);
    await request(app)
      .get(`/icons/${"0".repeat(40)}/x.png`)
      .expect(404);
  });
});

describe("world map", () => {
  it("joins the floors and leaves out story copies", async () => {
    const { body, headers } = await agent().get("/api/map").expect(200);
    expect(body.maps.map((m: { name: string }) => m.name)).toEqual(["Queensdale", "Kessex Hills", "Crystal Oasis"]);
    expect(body.icons.waypoint).toMatch(/^\/icons\//);
    expect(headers["cache-control"]).toContain("public");
    const { places } = body.maps[0] as { places: { kind: string; name: string }[] };
    expect(places).toContainEqual(expect.objectContaining({ kind: "dungeon", name: "Caudecus's Manor" }));
    expect(places).toContainEqual(expect.objectContaining({ kind: "heart", name: "Help the farmers" }));
    expect(places.some((place) => place.name.startsWith("Mount"))).toBe(false);
  });
  it("keeps its own copy of the map images", async () => {
    const tile = () => agent().get("/tiles/7/150/100.jpg");
    expect((await tile().expect(200)).headers["content-type"]).toBe("image/jpeg");
    const asked = () => mock.requests.filter((path) => path.startsWith("/1/1/")).length;
    const before = asked();
    await tile().expect(200);
    expect(asked()).toBe(before);
    await agent().get("/tiles/7/0/100.jpg").expect(404);
    await agent().get("/tiles/7/0/100.jpg").expect(404);
    expect(asked()).toBe(before + 1);
    for (const outside of ["8/1/1", "7/320/1", "7/1/448", "7/-1/1", "7/1/x", "7/01/1"])
      await agent().get(`/tiles/${outside}.jpg`).expect(404);
    expect(asked()).toBe(before + 1);
  });
  it("keeps showing the saved map when the API is down", async () => {
    const floor = "/v2/continents/1/floors/1";
    mock.broken.add(floor);
    await agent().get("/api/map").expect(200);
    await db.gameData.updateMany({ where: { kind: "built" }, data: { fetchedAt: new Date(0) } });
    expect((await agent().get("/api/map").expect(200)).body.maps).toHaveLength(3);
    await db.gameData.deleteMany({ where: { kind: "built" } });
    await agent().get("/api/map").expect(503);
  });
});
