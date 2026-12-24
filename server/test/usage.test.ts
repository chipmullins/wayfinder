import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { db } from "../src/lib/db.js";
import { analytics, engagement } from "../src/views/analytics.js";

const sent = vi.hoisted(() => [] as { endpoint: string; alert: { title: string; body: string } }[]);
vi.mock("web-push", async (original) => ({
  ...(await original<object>()),
  sendNotification: async (to: { endpoint: string }, payload: string) => {
    sent.push({ endpoint: to.endpoint, alert: JSON.parse(payload) });
  },
}));

const PASSWORD = "correct horse battery";
const DAY = 86_400_000;
const FIREFOX = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Version/19.0 Mobile/15E148 Safari/604.1";
let app: ReturnType<typeof createApp>;

afterAll(() => db.$disconnect());
beforeEach(async () => {
  sent.length = 0;
  await db.pageView.deleteMany();
  await db.announcement.deleteMany();
  await db.adminLog.deleteMany();
  await db.user.deleteMany();
  app = createApp();
});

function agent(userAgent = FIREFOX) {
  const a = request.agent(app);
  a.set("Origin", "http://localhost:5173").set("User-Agent", userAgent);
  return a;
}
async function player(name: string, isAdmin = false) {
  const a = agent();
  const { body } = await a
    .post("/api/auth/signup")
    .send({ email: `${name}@example.com`, displayName: name, password: PASSWORD })
    .expect(201);
  if (isAdmin) await db.user.update({ where: { id: body.user.id }, data: { isAdmin } });
  return { a, id: body.user.id as string };
}
const report = (page: string, seconds = 0, visit = randomUUID(), id = randomUUID(), rest = {}) => ({
  visit,
  platform: "web",
  views: [{ id, page, seconds }],
  ...rest,
});

describe("counting page views", () => {
  it("keeps the longest time of a view that's reported again", async () => {
    const { a, id } = await player("ada");
    const [visit, view] = [randomUUID(), randomUUID()];
    for (const seconds of [0, 90, 30])
      await a
        .post("/api/usage")
        .send(report("map", seconds, visit, view))
        .expect(204);
    const [row, ...more] = await db.pageView.findMany();
    expect(more).toEqual([]);
    expect(row).toMatchObject({ page: "map", seconds: 90, userId: id, device: "Computer", browser: "Firefox" });
    // Someone else's visit can't change it.
    await agent()
      .post("/api/usage")
      .send(report("map", 5000, randomUUID(), view))
      .expect(204);
    expect((await db.pageView.findFirstOrThrow()).seconds).toBe(90);
  });
  it("stores page names only, and the referring site without its path", async () => {
    await agent(IPHONE)
      .post("/api/usage")
      .send(report("/characters/Aurelia", 1, undefined, undefined, { referrer: "www.reddit.com" }))
      .expect(204);
    await agent()
      .post("/api/usage")
      .send(report("map", 1, undefined, undefined, { referrer: "https://x.com/?q=1" }))
      .expect(204);
    const rows = await db.pageView.findMany({ orderBy: { page: "asc" } });
    expect(rows).toMatchObject([
      { page: "map", referrer: null },
      { page: "other", referrer: "reddit.com", device: "Phone", browser: "Safari", userId: null },
    ]);
  });
  it("ignores bots and refuses nonsense", async () => {
    await agent("Googlebot/2.1").post("/api/usage").send(report("map")).expect(204);
    await agent()
      .post("/api/usage")
      .send({ ...report("map"), platform: "fridge" })
      .expect(400);
    await agent()
      .post("/api/usage")
      .send({ ...report("map"), views: [] })
      .expect(400);
    expect(await db.pageView.count()).toBe(0);
  });
  it("forgets who it was when an account is deleted", async () => {
    const { a, id } = await player("ada");
    await a.post("/api/usage").send(report("map")).expect(204);
    await db.user.delete({ where: { id } });
    expect((await db.pageView.findFirstOrThrow()).userId).toBeNull();
  });
});

describe("analytics", () => {
  // A Wednesday evening in New York that's already Thursday in UTC.
  const now = Date.parse("2026-12-24T03:30:00Z");
  const view = (at: number, page: string, rest: object = {}) => ({
    id: randomUUID(),
    visitId: randomUUID(),
    page,
    platform: "web",
    device: "Computer",
    at: new Date(at),
    lastAt: new Date(at),
    seconds: 60,
    ...rest,
  });

  it("is for admins", async () => {
    const { a } = await player("ada");
    for (const path of ["analytics", "engagement", "announcements"]) {
      await a.get(`/api/admin/${path}`).expect(403);
      await agent().get(`/api/admin/${path}`).expect(401);
    }
    await a.post("/api/admin/announcements").send({ kind: "info", title: "Hi" }).expect(403);
    const boss = await player("boss", true);
    await boss.a.get("/api/admin/analytics?days=7&platform=app&tz=America/New_York").expect(200);
    await boss.a.get("/api/admin/analytics?tz=Nowhere/Land").expect(400);
    await boss.a.get("/api/admin/analytics?days=8").expect(400);
  });

  it("adds up days, pages, visits and the period before", async () => {
    const { id: userId } = await player("ada");
    const visitId = randomUUID();
    await db.pageView.createMany({
      data: [
        view(now - 60_000, "events", { visitId, userId, seconds: 100 }),
        view(now - 30 * 60_000, "dashboard", { visitId, userId, seconds: 20 }),
        view(now - DAY, "events", { platform: "ios", version: "1.0.0", device: "Phone" }),
        view(now - 8 * DAY, "events"),
        view(now - 7 * DAY + 3_600_000, "map"), // later in the day than now, so outside both periods
        view(now - 30 * DAY, "map"),
      ],
    });
    const seen = await analytics(7, "all", "America/New_York", now);
    expect(seen.totals).toEqual({ views: 3, visits: 2, players: 1, guestVisits: 1, visitSeconds: 90 });
    expect(seen.previous).toMatchObject({ views: 1, visits: 1 });
    expect(seen.daily).toHaveLength(7);
    expect(seen.daily.at(-1)).toEqual({ day: "2026-12-23", views: 2, players: 1, visits: 1 });
    expect(seen.daily.at(-2)).toMatchObject({ day: "2026-12-22", views: 1 });
    expect(seen.daily[0]).toEqual({ day: "2026-12-17", views: 0, players: 0, visits: 0 });
    expect(seen.pages[0]).toEqual({
      page: "events",
      views: 2,
      players: 1,
      visits: 2,
      seconds: 80,
      starts: 1,
      ends: 2,
      viewsBefore: 1,
    });
    expect(seen.pages.find((p) => p.page === "dashboard")).toMatchObject({ starts: 1, ends: 0 });
    expect(seen.pages.find((p) => p.page === "wallet")).toMatchObject({ views: 0 });
    expect(seen.hours).toContainEqual({ weekday: 3, hour: 22, views: 2 });
    expect(seen.live).toEqual([{ page: "events", people: 1 }]);
    expect(seen.people).toMatchObject([{ displayName: "ada", views: 2, visits: 1, seconds: 120 }]);
    expect(seen.sources.versions).toEqual([{ name: "ios 1.0.0", visits: 1 }]);
    const inApp = await analytics(7, "app", "America/New_York", now);
    expect(inApp.totals.views).toBe(1);
    expect((await analytics(7, "web", "UTC", now)).totals.views).toBe(2);
  });

  it("works before anything was counted", async () => {
    expect(await analytics(30, "all", "UTC")).toMatchObject({
      since: null,
      previous: null,
      totals: { views: 0, visitSeconds: 0 },
    });
    expect((await engagement()).retention).toHaveLength(8);
  });

  it("follows each week's new players", async () => {
    const { id } = await player("ada");
    await player("eve");
    await db.user.updateMany({ data: { createdAt: new Date(now - 14 * DAY), lastSeenAt: new Date(now) } });
    await db.trackedEvent.create({ data: { userId: id, eventId: "tequatl" } });
    await db.pageView.createMany({
      data: [view(now - 7 * DAY, "map", { userId: id }), view(now, "map", { userId: id })],
    });
    const seen = await engagement(now);
    expect(seen.retention.at(-3)).toEqual({ week: "2026-12-07", joined: 2, active: [null, 1, 1] });
    expect(seen.funnel).toEqual({ signedUp: 2, connected: 0, cameBack: 0, activeNow: 0 });
    expect(seen.features.stars).toBe(1);
    expect(seen.popular.events).toEqual([{ name: "Tequatl the Sunless", players: 1 }]);
  });
});

describe("announcements", () => {
  const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();

  it("shows one to everyone until they close it or it ends", async () => {
    const boss = await player("boss", true);
    const ada = await player("ada");
    const { body } = await boss.a
      .post("/api/admin/announcements")
      .send({ kind: "maintenance", title: " Down soon ", happensAt: inAnHour(), endsAt: null })
      .expect(201);
    const seenBy = async (a: ReturnType<typeof agent>) =>
      (await a.get("/api/announcements").expect(200)).body.announcements;
    expect(await seenBy(agent())).toMatchObject([{ kind: "maintenance", title: "Down soon", body: "", endsAt: null }]);
    expect(JSON.stringify(await seenBy(agent()))).not.toContain("boss");
    await agent().post(`/api/announcements/${body.id}/dismiss`).expect(401);
    for (let i = 0; i < 2; i++) await ada.a.post(`/api/announcements/${body.id}/dismiss`).expect(200);
    await ada.a.post(`/api/announcements/${randomUUID()}/dismiss`).expect(404);
    expect(await seenBy(ada.a)).toEqual([]);
    expect(await seenBy(boss.a)).toHaveLength(1);
    await boss.a.post(`/api/admin/announcements/${body.id}/end`).expect(200);
    expect(await seenBy(boss.a)).toEqual([]);
    const history = (await boss.a.get("/api/admin/announcements")).body.announcements;
    expect(history).toMatchObject([{ running: false, dismissed: 1, alertedDevices: null, adminName: "boss" }]);
    expect(sent).toEqual([]);
    expect((await boss.a.get("/api/admin/log")).body.log.map((e: { action: string }) => e.action)).toEqual([
      "end-announcement",
      "announce",
    ]);
  });
  it("checks what's posted", async () => {
    const { a } = await player("boss", true);
    const post = (body: object) => a.post("/api/admin/announcements").send(body);
    await post({ kind: "info", title: " " }).expect(400);
    await post({ kind: "shout", title: "Hi" }).expect(400);
    await post({ kind: "info", title: "Hi", endsAt: new Date(0).toISOString() }).expect(400);
  });
  it("alerts only the devices that want news", async () => {
    const boss = await player("boss", true);
    const ada = await player("ada");
    const { id: sessionId } = await db.session.findFirstOrThrow({ where: { userId: ada.id } });
    const device = { sessionId, p256dh: "x", auth: "x" };
    await db.pushDevice.createMany({
      data: [
        { ...device, endpoint: "https://fcm.googleapis.com/news", topics: ["news"] },
        { ...device, endpoint: "https://fcm.googleapis.com/trades", topics: ["trades"] },
      ],
    });
    await boss.a
      .post("/api/admin/announcements")
      .send({ kind: "maintenance", title: "Down soon", body: "Back by nine.", happensAt: inAnHour(), push: true })
      .expect(201);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      endpoint: "https://fcm.googleapis.com/news",
      alert: { title: "Down soon", body: "Starts in about 60 minutes. Back by nine." },
    });
    expect(await db.sentAlert.findMany()).toMatchObject([{ userId: ada.id, topic: "news", title: "Down soon" }]);
    expect((await boss.a.get("/api/admin/announcements")).body).toMatchObject({
      devices: 1,
      announcements: [{ alertedDevices: 1 }],
    });
  });
});
