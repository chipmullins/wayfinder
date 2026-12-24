import type { Server } from "node:http";
import { createECDH, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "../src/gw2/types.js";

const sent: { endpoint: string; title: string; body: string }[] = [];
vi.mock("web-push", () => ({
  sendNotification: async (to: { endpoint: string }, payload: string) => {
    const { title, body } = JSON.parse(payload);
    sent.push({ endpoint: to.endpoint, title, body });
  },
}));

const { createMockApi, FULL_KEY } = await import("../mock/server.js");
const { createApp } = await import("../src/app.js");
const { newTrades } = await import("../src/alerts/trades.js");
const { checkPrices, checkTrades } = await import("../src/alerts/watches.js");
const { loadTradeable } = await import("../src/gw2/prices.js");
const { syncAccount } = await import("../src/gw2/sync.js");
const { coins } = await import("../src/lib/coins.js");
const { db } = await import("../src/lib/db.js");

const SOLD = "/v2/commerce/transactions/history/sells";
const MINUTE = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const trade = (id: number, item_id: number, price: number, quantity: number, created = 600, purchased = 5) =>
  ({
    id,
    item_id,
    price,
    quantity,
    created: ago(created * MINUTE),
    purchased: ago(purchased * MINUTE),
  }) satisfies Transaction;

const mock = createMockApi();
let gw2: Server;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  await db.gameData.deleteMany();
  gw2 = mock.app.listen(4199, "127.0.0.1");
});
afterAll(async () => {
  gw2.close();
  await db.$disconnect();
});
beforeEach(async () => {
  sent.length = 0;
  mock.changed.clear();
  mock.broken.clear();
  await db.user.deleteMany();
  app = createApp();
});

async function player(topics: string[], email = "ada@example.com") {
  const a = request.agent(app);
  a.set("Origin", "http://localhost:5173");
  await a.post("/api/auth/signup").send({ email, displayName: "Ada", password: "correct horse battery" }).expect(201);
  const p256dh = createECDH("prime256v1").generateKeys("base64url");
  const keys = { p256dh, auth: randomBytes(16).toString("base64url") };
  const endpoint = `https://fcm.googleapis.com/fcm/send/${email}`;
  await a.put("/api/alerts/device").send({ endpoint, keys, leadMinutes: null, topics }).expect(200);
  return a;
}
const connect = async (a: Awaited<ReturnType<typeof player>>) => {
  await a.post("/api/accounts").send({ key: FULL_KEY }).expect(201);
  return db.gw2Account.findFirstOrThrow();
};
/** Makes a price in our cache old, and changes what the API answers next. */
const setPrice = async (id: number, buy: number, sell: number) => {
  const data = { id, buys: { quantity: 1, unit_price: buy }, sells: { quantity: 1, unit_price: sell } };
  await db.gameData.updateMany({ where: { kind: "commerce/prices", id: String(id) }, data: { data } });
};

describe("trade alerts", () => {
  it("says nothing about old trades when an account is connected", async () => {
    await connect(await player(["trades"]));
    expect(sent).toEqual([]);
  });
  it("tells you once when something sells", async () => {
    const account = await connect(await player(["trades"]));
    mock.changed.set(SOLD, [trade(50, 109, 2700, 100), trade(51, 217, 38_500, 1)]);
    await syncAccount(account);
    await syncAccount(account);
    // 270,000 + 38,500, less 10%
    expect(sent).toMatchObject([
      {
        title: "Sold: 100 × Vial of Powerful Blood, Brightsteel Hammer",
        body: "27g 76s 50c after the sale fee is waiting for you.",
      },
    ]);
  });
  it("checks between full syncs, but only for players who asked", async () => {
    await connect(await player(["prices"]));
    await db.gw2Account.updateMany({ data: { lastSyncedAt: new Date(Date.now() - 20 * MINUTE) } });
    mock.requests.length = 0;
    await checkTrades();
    expect(mock.requests).toEqual([]);
    await db.pushDevice.updateMany({ data: { topics: ["trades"] } });
    mock.changed.set(SOLD, [trade(52, 107, 2500, 1)]);
    await checkTrades();
    expect(sent.map((s) => s.title)).toEqual(["Sold: Mithril Ore"]);
    expect(mock.requests).toContain("/v2/commerce/delivery");
    expect(mock.requests).not.toContain("/v2/account/bank");
    mock.requests.length = 0;
    await checkTrades();
    expect(mock.requests.sort()).toEqual(["/v2/commerce/transactions/history/buys", SOLD]);
  });
  it("doesn't repeat itself after an API outage", async () => {
    const account = await connect(await player(["trades"]));
    mock.broken.add(SOLD);
    await syncAccount(account);
    mock.broken.clear();
    await syncAccount(account);
    expect(sent).toEqual([]);
  });
  it("skips instant sales and old ones, and notices when more of an order fills", () => {
    const first = trade(1, 107, 10, 5);
    const more = { ...first, quantity: 8, purchased: ago(MINUTE) };
    expect(newTrades([first], [first])).toEqual([]);
    expect(newTrades([first], [more])).toEqual([{ ...more, quantity: 3 }]);
    expect(newTrades([], [trade(2, 107, 10, 5, 5, 5), trade(3, 107, 10, 5, 9000, 3000)])).toEqual([]);
  });
});

describe("price watches", () => {
  it("alerts once when the price is reached, and again only when asked", async () => {
    const a = await player(["prices"]);
    await a.put("/api/trading-post/watches").send({ itemId: 107, side: "buy", price: 2000 }).expect(200);
    await a.put("/api/trading-post/watches").send({ itemId: 107, side: "sell", price: 3000 }).expect(200);
    await checkPrices();
    expect(sent).toEqual([]);
    await setPrice(107, 1900, 1950);
    await checkPrices();
    await checkPrices();
    expect(sent).toMatchObject([{ title: "Mithril Ore", body: "Now listed for 19s 50c." }]);
    const { watches } = (await a.get("/api/trading-post/watches").expect(200)).body;
    expect(watches.map((w: { side: string; reachedAt: string | null }) => [w.side, w.reachedAt !== null])).toEqual([
      ["sell", false],
      ["buy", true],
    ]);
    const again = await a.put("/api/trading-post/watches").send({ itemId: 107, side: "buy", price: 2000 }).expect(400);
    expect(again.body.error).toBe("It's already listed for 19s 50c.");
    await setPrice(107, 3100, 3300);
    await a.put("/api/trading-post/watches").send({ itemId: 107, side: "buy", price: 2000 }).expect(200);
    await checkPrices();
    expect(sent.at(-1)!.body).toBe("The highest offer is now 31s.");
    expect(sent).toHaveLength(2);
  });
  it("refuses items that can't be traded, and other people's watches", async () => {
    const a = await player(["prices"]);
    await a.put("/api/trading-post/watches").send({ itemId: 110, side: "buy", price: 5 }).expect(400);
    await a.put("/api/trading-post/watches").send({ itemId: 101, side: "buy", price: 0 }).expect(400);
    await a.put("/api/trading-post/watches").send({ itemId: 101, side: "buy", price: 5 }).expect(200);
    const b = await player([], "ben@example.com");
    const { id } = (await a.get("/api/trading-post/watches")).body.watches[0];
    expect((await b.get("/api/trading-post/watches")).body.watches).toEqual([]);
    await b.delete(`/api/trading-post/watches/${id}`).expect(200);
    expect(await db.priceWatch.count()).toBe(1);
    await a.delete(`/api/trading-post/watches/${id}`).expect(200);
    expect(await db.priceWatch.count()).toBe(0);
    await request(app).get("/api/trading-post/watches").expect(401);
  });
});

describe("price lookup", () => {
  it("finds anything on the Trading Post by name", async () => {
    const a = await player([]);
    await loadTradeable();
    const { items } = (await a.get("/api/trading-post/items?q=mithril").expect(200)).body;
    expect(items.map((item: { name: string }) => item.name)).toContain("Mithril Ore");
    // Can't be traded, so it isn't listed.
    expect((await a.get("/api/trading-post/items?q=gift of expl")).body.items).toEqual([]);
    expect((await a.get("/api/trading-post/items?q=%25%25")).body.items).toEqual([]);
  });
  it("writes coins the way the game does", () => {
    expect(coins(0)).toBe("0c");
    expect(coins(12_345_678)).toBe("1,234g 56s 78c");
    expect(coins(20_000)).toBe("2g");
  });
});
