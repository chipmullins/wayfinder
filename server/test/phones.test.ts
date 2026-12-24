import type { Server } from "node:http";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createMockApi, FULL_KEY } from "../mock/server.js";
import { alertUser, sendDue } from "../src/alerts/alerts.js";
import { gonePhones } from "../src/alerts/phones.js";
import { checkReminders } from "../src/alerts/reminders.js";
import { createApp } from "../src/app.js";
import { db } from "../src/lib/db.js";
import { nextDailyReset, nextWeeklyReset } from "../src/lib/time.js";

const PHONE = "ExponentPushToken[abcdefghijklmnopqrstuv]";
const MINUTE = 60_000;
const DAY = 86_400_000;

interface Message {
  to: string;
  title: string;
  body: string;
  categoryId?: string;
  data: { url: string; waypoint?: string };
}
let sent: Message[] = [];
let ticket: object = { status: "ok", id: "receipt-1" };
let receipts: object = {};

const mock = createMockApi();
let gw2: Server;
let app: ReturnType<typeof createApp>;
const realFetch = fetch;

beforeAll(async () => {
  await db.gameData.deleteMany();
  gw2 = mock.app.listen(4199, "127.0.0.1");
});
afterAll(async () => {
  gw2.close();
  await db.$disconnect();
});
beforeEach(async () => {
  sent = [];
  ticket = { status: "ok", id: "receipt-1" };
  receipts = {};
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    if (!String(url).startsWith("https://exp.host/")) return realFetch(url, init);
    if (String(url).endsWith("/getReceipts")) return Response.json({ data: receipts });
    sent.push(JSON.parse(String(init?.body)));
    return Response.json({ data: ticket });
  });
  mock.changed.clear();
  mock.broken.clear();
  await db.user.deleteMany();
  app = createApp();
});
afterEach(() => void vi.unstubAllGlobals());

const details = { email: "ada@example.com", displayName: "Ada", password: "correct horse battery" };

async function phone() {
  const res = await request(app).post("/api/auth/signup").set("X-Mistlog-App", "1").send(details).expect(201);
  const token = res.body.token as string;
  const call = (method: "get" | "post" | "put" | "delete", path: string) =>
    request(app)[method](`/api${path}`).set("X-Mistlog-App", "1").set("Authorization", `Bearer ${token}`);
  return { call, token, cookie: res.headers["set-cookie"], userId: res.body.user.id as string };
}
type Phone = Awaited<ReturnType<typeof phone>>;
const turnOn = ({ call }: Phone, topics: string[], leadMinutes: number | null = null) =>
  call("put", "/alerts/device").send({ endpoint: PHONE, leadMinutes, topics }).expect(200);

describe("signing in from the app", () => {
  it("uses a token instead of a cookie", async () => {
    const { call, token, cookie } = await phone();
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(cookie).toBeUndefined();
    expect((await call("get", "/auth/me")).body.user).toMatchObject({ displayName: "Ada" });
    await call("post", "/auth/signout").expect(200);
    expect((await call("get", "/auth/me")).body.user).toBeNull();
  });
  it("doesn't let a website borrow a cookie by claiming to be the app", async () => {
    const browser = request.agent(app);
    const { email, password } = details;
    await phone();
    const res = await browser
      .post("/api/auth/signin")
      .set("Origin", "http://localhost:5173")
      .send({ email, password })
      .expect(200);
    expect(res.body.token).toBeUndefined();
    await browser
      .delete("/api/auth/me")
      .set("Origin", "https://evil.example")
      .set("X-Mistlog-App", "1")
      .send({ password })
      .expect(401);
  });
  it("ignores a token without the app's header, and never allows other sites", async () => {
    const { token } = await phone();
    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
    expect(res.body.user).toBeNull();
    const ask = await request(app)
      .options("/api/auth/me")
      .set("Origin", "https://evil.example")
      .set("Access-Control-Request-Headers", "x-mistlog-app");
    expect(ask.headers["access-control-allow-origin"]).toBeUndefined();
    expect(ask.headers["access-control-allow-headers"]).toBeUndefined();
  });
  it("keeps the app signed in while it's used", async () => {
    const { call } = await phone();
    await db.session.updateMany({ data: { expiresAt: new Date(Date.now() + 5 * DAY) } });
    await call("get", "/auth/me").expect(200);
    expect((await db.session.findFirstOrThrow()).expiresAt.getTime()).toBeGreaterThan(Date.now() + 179 * DAY);
  });
});

describe("alerts on phones", () => {
  it("sends starred events with their waypoint, and lists them once", async () => {
    const p = await phone();
    await p.call("put", "/events/tequatl/tracked").send({ tracked: true }).expect(200);
    await turnOn(p, [], 10);
    const start = nextDailyReset() + 3 * 60 * MINUTE;
    await sendDue(start - 10 * MINUTE - 1000, start - 10 * MINUTE);
    expect(sent).toMatchObject([{ to: PHONE, title: "Tequatl the Sunless", categoryId: "event" }]);
    expect(sent[0]!.data.waypoint).toMatch(/^\[&.+\]$/);
    const list = (await p.call("get", "/alerts/sent")).body;
    expect(list).toMatchObject({ unread: 1, alerts: [{ title: "Tequatl the Sunless", topic: "events" }] });
    await p.call("post", "/alerts/sent/read").expect(200);
    expect((await p.call("get", "/alerts/sent")).body.unread).toBe(0);
  });
  it("only takes Expo's tokens", async () => {
    const { call } = await phone();
    for (const endpoint of ["ExponentPushToken[]", "ExponentPushToken[a b c d e f g h]", "https://exp.host/x"])
      await call("put", "/alerts/device").send({ endpoint, leadMinutes: 10, topics: [] }).expect(400);
  });
  it("forgets phones without the app, right away or from the receipt", async () => {
    const p = await phone();
    const alert = { title: "Sold", body: "", tag: "sold-1", url: "/trading-post", expires: Date.now() + DAY };
    await turnOn(p, ["trades"]);
    await alertUser(p.userId, "trades", alert);
    receipts = { "receipt-1": { status: "error", details: { error: "DeviceNotRegistered" } } };
    expect(await gonePhones()).toEqual([]);
    expect(await gonePhones(Date.now() + 20 * MINUTE)).toEqual([PHONE]);
    ticket = { status: "error", details: { error: "DeviceNotRegistered" } };
    await alertUser(p.userId, "trades", alert);
    expect(await db.pushDevice.count()).toBe(0);
    expect(await db.sentAlert.count()).toBe(1);
  });
});

describe("reminders", () => {
  async function connected(topics: string[]) {
    const p = await phone();
    await p.call("post", "/accounts").send({ key: FULL_KEY }).expect(201);
    await turnOn(p, topics);
    return p;
  }
  it("says once what's left before the daily and weekly resets", async () => {
    await connected(["daily", "weekly"]);
    const daily = nextDailyReset();
    // Stay clear of the weekly window, wherever today happens to fall.
    const soon = daily - 30 * MINUTE;
    await checkReminders(daily - 2 * 60 * MINUTE);
    const early = sent.filter((m) => m.data.url === "/dailies");
    expect(early).toEqual([]);
    await checkReminders(soon);
    await checkReminders(soon + 5 * MINUTE);
    expect(sent.filter((m) => m.data.url === "/dailies")).toMatchObject([
      { title: "Your dailies reset soon", body: expect.stringMatching(/^[34] Wizard's Vault objectives left/) },
    ]);
    sent = [];
    await db.sentAlert.deleteMany();
    await checkReminders(nextWeeklyReset() - 60 * MINUTE);
    expect(sent.filter((m) => m.data.url === "/weeklies")).toHaveLength(1);
  });
  it("stays quiet when nobody asked, or nothing is left", async () => {
    const p = await connected(["trades"]);
    await checkReminders(nextDailyReset() - 30 * MINUTE);
    expect(sent).toEqual([]);
    await turnOn(p, ["daily"]);
    mock.changed.set("/v2/account/wizardsvault/daily", {
      meta_progress_current: 4,
      meta_progress_complete: 4,
      objectives: [],
    });
    const { body } = await p.call("get", "/accounts");
    await p.call("post", `/accounts/${body.accounts[0].id}/sync`);
    await db.gw2Account.updateMany({ data: { lastSyncedAt: null } });
    await checkReminders(nextDailyReset() - 30 * MINUTE);
    expect(sent.filter((m) => m.data.url === "/dailies")).toEqual([]);
  });
  it("announces a birthday once, on the day", async () => {
    await connected(["birthdays"]);
    // The mock's Krell has a birthday tomorrow.
    const tomorrow = Date.now() + 1.5 * DAY;
    await checkReminders(tomorrow);
    await checkReminders(tomorrow + 5 * MINUTE);
    expect(sent.map((m) => m.title)).toEqual([expect.stringMatching(/^Krell Ironhide turns \d+ today$/)]);
  });
});
