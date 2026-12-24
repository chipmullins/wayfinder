import type { Server } from "node:http";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { accountData } from "../mock/data.js";
import { createMockApi, FULL_KEY, LIMITED_KEY } from "../mock/server.js";
import { createApp } from "../src/app.js";
import { gainsBetween } from "../src/gw2/progress.js";
import { dueAccounts, syncAccount } from "../src/gw2/sync.js";
import type { Account, ItemStack, WalletEntry } from "../src/gw2/types.js";
import { db } from "../src/lib/db.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const START = Date.parse("2026-12-10T18:00:00Z");
const mock = createMockApi();
let gw2: Server;

beforeAll(async () => {
  await db.gameData.deleteMany();
  gw2 = mock.app.listen(4199, "127.0.0.1");
});
afterAll(async () => {
  gw2.close();
  await db.$disconnect();
});
beforeEach(async () => {
  mock.broken.clear();
  mock.changed.clear();
  await db.user.deleteMany();
  vi.useFakeTimers({ toFake: ["Date"], now: START });
});
afterEach(() => void vi.useRealTimers());

async function connected(key = FULL_KEY) {
  const a = request.agent(createApp());
  a.set("Origin", "http://localhost:5173");
  await a
    .post("/api/auth/signup")
    .send({ email: "ada@example.com", displayName: "Ada", password: "correct horse battery" })
    .expect(201);
  const res = await a.post("/api/accounts").send({ key }).expect(201);
  const id = res.body.account.id as string;
  const get = async (page: string) => (await a.get(`/api/accounts/${id}/${page}`).expect(200)).body;
  return { a, id, get };
}

const sample = <T>(path: string) => accountData[path]!.body() as T;

/** Changes what the mock API reports: seconds played, copper and ectos since the start. */
function play({ played = 0, copper = 0, ectos = 0 }) {
  const account = sample<Account>("/v2/account");
  mock.changed.set("/v2/account", { ...account, age: account.age + played });
  mock.changed.set(
    "/v2/account/wallet",
    sample<WalletEntry[]>("/v2/account/wallet").map((w) => (w.id === 1 ? { ...w, value: w.value + copper } : w)),
  );
  mock.changed.set(
    "/v2/account/bank",
    sample<(ItemStack | null)[]>("/v2/account/bank").map((s) => (s?.id === 101 ? { ...s, count: s.count + ectos } : s)),
  );
}

async function syncAt(id: string, time: number) {
  vi.setSystemTime(time);
  await syncAccount(await db.gw2Account.findUniqueOrThrow({ where: { id } }));
}

describe("daily numbers", () => {
  it("keeps the last numbers of each day and leaves missed days out", async () => {
    const { id, get } = await connected();
    play({ copper: 500 });
    await syncAt(id, START + HOUR);
    play({ copper: 900 });
    await syncAt(id, START + 72 * HOUR);
    const { days, currencies } = await get("progress");
    expect(days).toMatchObject([
      { day: "2026-12-10", coins: 12_843_812, points: 5296, masteryPoints: 258, wvwRank: 1284 },
      { day: "2026-12-13", coins: 12_844_212 },
    ]);
    expect(currencies.map((c: { name: string }) => c.name)).toContain("Karma");
    expect((await get("progress/currencies/2")).days[0]).toEqual({ day: "2026-12-10", value: 4_812_330 });
  });
  it("doesn't pass off old numbers as today's when the API is down", async () => {
    const { id, get } = await connected();
    mock.broken.add("/v2/account/wallet");
    await syncAt(id, START + 24 * HOUR);
    expect((await get("progress")).days[1]).toMatchObject({ day: "2026-12-11", coins: null, points: 5296 });
  });
  it("records what a limited key can see", async () => {
    const { get } = await connected(LIMITED_KEY);
    expect((await get("progress")).days).toMatchObject([{ coins: 12_843_312, points: null, masteryPoints: null }]);
  });
  it("syncs absent players every three hours, and again just before the reset", async () => {
    const { id } = await connected();
    const due = async (time: number) => (await dueAccounts(time)).map((account) => account.id);
    expect(await due(START + 2.9 * HOUR)).toEqual([]);
    expect(await due(START + 3.1 * HOUR)).toEqual([id]);
    await syncAt(id, START + 3.1 * HOUR);
    expect(await due(START + 5.4 * HOUR)).toEqual([]);
    // Half an hour before the reset at midnight UTC
    expect(await due(START + 5.6 * HOUR)).toEqual([id]);
    await syncAt(id, START + 5.6 * HOUR);
    expect(await due(START + 8.5 * HOUR)).toEqual([]);
    expect(await due(START + 8.7 * HOUR)).toEqual([id]);
    expect(await due(START + 100 * 24 * HOUR)).toEqual([]);
  });
});

describe("play sessions", () => {
  it("adds up one session across syncs", async () => {
    const { id, get } = await connected();
    play({ played: 300, copper: 100 });
    await syncAt(id, START + 5 * MINUTE);
    play({ played: 600, copper: -50, ectos: 7 });
    await syncAt(id, START + 10 * MINUTE);
    const { sessions } = await get("sessions");
    expect(sessions).toMatchObject([
      { playedSeconds: 600, coins: -50, itemsGained: 1, exact: true, startedAt: new Date(START).toISOString() },
    ]);
    expect((await get(`sessions/${sessions[0].id}`)).items).toMatchObject([{ name: "Glob of Ectoplasm", change: 7 }]);
  });
  it("counts loot the API reports after logging out", async () => {
    const { id, get } = await connected();
    play({ played: 300 });
    await syncAt(id, START + 5 * MINUTE);
    play({ played: 300, ectos: 3 });
    await syncAt(id, START + 10 * MINUTE);
    expect((await get("sessions")).sessions).toMatchObject([
      { itemsGained: 1, endedAt: new Date(START + 5 * MINUTE).toISOString() },
    ]);
  });
  it("carries on when nothing was watching but the player never stopped", async () => {
    const { id, get } = await connected();
    play({ played: 300 });
    await syncAt(id, START + 5 * MINUTE);
    play({ played: 300 + 7200, copper: 40 });
    await syncAt(id, START + 135 * MINUTE);
    expect((await get("sessions")).sessions).toMatchObject([{ playedSeconds: 7500, coins: 40 }]);
  });
  it("starts a new session after a break", async () => {
    const { id, get } = await connected();
    play({ played: 300, copper: 10 });
    await syncAt(id, START + 5 * MINUTE);
    await syncAt(id, START + 3 * HOUR);
    play({ played: 600, copper: 30 });
    await syncAt(id, START + 3 * HOUR + 5 * MINUTE);
    expect((await get("sessions")).sessions).toMatchObject([{ coins: 20, exact: true }, { coins: 10 }]);
  });
  it("admits it when it can't tell exactly when play happened", async () => {
    const { id, get } = await connected();
    play({ played: 3600, copper: 10 });
    await syncAt(id, START + 48 * HOUR);
    expect((await get("sessions")).sessions).toMatchObject([{ playedSeconds: 3600, exact: false }]);
  });
  it("doesn't call it a loss when part of the account can't be read", async () => {
    const { id, get } = await connected();
    mock.broken.add("/v2/characters").add("/v2/account/wallet");
    play({ played: 300 });
    await syncAt(id, START + 5 * MINUTE);
    const { sessions } = await get("sessions");
    expect(sessions).toMatchObject([{ coins: 0, itemsGained: 0, currencies: [] }]);
    expect((await get(`sessions/${sessions[0].id}`)).items).toEqual([]);
  });
  it("keeps players out of each other's sessions", async () => {
    const { a, id, get } = await connected();
    play({ played: 300 });
    await syncAt(id, START + 5 * MINUTE);
    const session = (await get("sessions")).sessions[0].id;
    const other = request.agent(createApp()).set("Origin", "http://localhost:5173");
    await other
      .post("/api/auth/signup")
      .send({ email: "eve@example.com", displayName: "Eve", password: "correct horse battery" })
      .expect(201);
    for (const page of ["progress", "progress/currencies/1", "sessions", `sessions/${session}`])
      await other.get(`/api/accounts/${id}/${page}`).expect(404);
    await a.get(`/api/accounts/${id}/sessions/nope`).expect(404);
  });
});

it("ignores parts that are missing on either side", () => {
  expect(gainsBetween({ points: 5, items: { 1: 2 } }, { wallet: { 1: 9 }, items: { 2: 1 } })).toEqual({
    points: 0,
    masteryPoints: 0,
    wallet: {},
    items: { 1: -2, 2: 1 },
  });
});
