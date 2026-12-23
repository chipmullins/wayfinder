import { createECDH, randomBytes } from "node:crypto";
import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PushSubscription } from "web-push";

const sent: { endpoint: string; payload: { title: string; body: string } }[] = [];
let answer: { statusCode: number } | null = null;
vi.mock("web-push", async (original) => {
  const real = await original<typeof import("web-push")>();
  return {
    ...real,
    sendNotification: async (to: PushSubscription, payload: string, options: object) => {
      // Encrypts and signs for real, and stops just short of the network.
      const { timeout: _, ...rest } = options as { timeout: number };
      const details = real.generateRequestDetails(to, payload, rest);
      expect(details.headers.Authorization).toMatch(/^vapid t=/);
      expect(String(details.body)).not.toContain("Starts in");
      if (answer) throw Object.assign(new Error("refused"), answer);
      sent.push({ endpoint: to.endpoint, payload: JSON.parse(payload) });
    },
  };
});

const { createApp } = await import("../src/app.js");
const { sendDue, startsBetween } = await import("../src/alerts/alerts.js");
const { isPushService } = await import("../src/alerts/push.js");
const { events } = await import("../src/events/schedule.js");
const { db } = await import("../src/lib/db.js");

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const at = (h: number, m = 0, s = 0) => Date.now() - (Date.now() % 86_400_000) + ((h * 60 + m) * 60 + s) * 1000;
const browser = (endpoint = ENDPOINT, leadMinutes = 10) => {
  const pair = createECDH("prime256v1");
  return {
    endpoint,
    leadMinutes,
    keys: { p256dh: pair.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") },
  };
};

let app: ReturnType<typeof createApp>;
async function player(email: string) {
  const a = request.agent(app);
  a.set("Origin", "http://localhost:5173");
  await a.post("/api/auth/signup").send({ email, displayName: "Ada", password: "correct horse battery" }).expect(201);
  await a.put("/api/events/tequatl/tracked").send({ tracked: true }).expect(200);
  return a;
}
beforeEach(async () => {
  sent.length = 0;
  answer = null;
  await db.user.deleteMany();
  app = createApp();
});
afterAll(() => db.$disconnect());

describe("event alerts", () => {
  it("finds starts, across midnight too", () => {
    const tequatl = events.filter((e) => e.id === "tequatl");
    expect(startsBetween(tequatl, at(2, 59), at(3)).map((run) => run.start)).toEqual([at(3)]);
    expect(startsBetween(tequatl, at(3), at(3, 1))).toEqual([]);
    expect(startsBetween(tequatl, at(23, 59, 55), at(24, 0, 5)).map((run) => run.start)).toEqual([at(24)]);
  });
  it("sends one alert, only for starred events, at the chosen time", async () => {
    const a = await player("ada@example.com");
    await a.put("/api/alerts/device").send(browser()).expect(200);
    await sendDue(at(2, 49, 40), at(2, 49, 50));
    expect(sent).toEqual([]);
    await sendDue(at(2, 49, 50), at(2, 50));
    await sendDue(at(2, 50), at(2, 50, 10));
    await sendDue(at(2, 54, 50), at(2, 55));
    expect(sent.map((s) => s.payload)).toMatchObject([
      { title: "Tequatl the Sunless", body: "Starts in 10 minutes. Sparkfly Fen" },
    ]);
  });
  it("stops after signing out", async () => {
    const a = await player("ada@example.com");
    await a.put("/api/alerts/device").send(browser()).expect(200);
    await a.post("/api/auth/signout").expect(200);
    await sendDue(at(2, 49, 50), at(2, 50));
    expect(sent).toEqual([]);
    expect(await db.pushDevice.count()).toBe(0);
  });
  it("forgets browsers that cancelled, but keeps them through an outage", async () => {
    const a = await player("ada@example.com");
    await a.put("/api/alerts/device").send(browser()).expect(200);
    answer = { statusCode: 500 };
    await sendDue(at(2, 49, 50), at(2, 50));
    expect(await db.pushDevice.count()).toBe(1);
    answer = { statusCode: 410 };
    await sendDue(at(2, 49, 50), at(2, 50));
    expect(await db.pushDevice.count()).toBe(0);
  });
  it("moves a shared browser to whoever signed in last", async () => {
    const a = await player("ada@example.com");
    const b = await player("ben@example.com");
    await a.put("/api/alerts/device").send(browser()).expect(200);
    await b.put("/api/alerts/device").send(browser()).expect(200);
    await a.post("/api/alerts/test").send({ endpoint: ENDPOINT }).expect(404);
    await b.post("/api/alerts/test").send({ endpoint: ENDPOINT }).expect(200);
    await a.delete("/api/alerts/device").send({ endpoint: ENDPOINT }).expect(200);
    expect(await db.pushDevice.count()).toBe(1);
    await b.delete("/api/alerts/device").send({ endpoint: ENDPOINT }).expect(200);
    expect(await db.pushDevice.count()).toBe(0);
  });
  it("only sends to the browser makers' servers", async () => {
    for (const url of [
      "https://fcm.googleapis.com/x",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://db5p.notify.windows.com/w/?token=x",
      "https://web.push.apple.com/x",
    ])
      expect(isPushService(url)).toBe(true);
    for (const url of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/fcm.googleapis.com",
      "https://localhost/x",
      "https://fcm.googleapis.com:22/x",
      "nope",
    ])
      expect(isPushService(url)).toBe(false);
    const a = await player("ada@example.com");
    await a.put("/api/alerts/device").send(browser("https://127.0.0.1/x")).expect(400);
    await a
      .put("/api/alerts/device")
      .send({ ...browser(), leadMinutes: 7 })
      .expect(400);
    await a
      .put("/api/alerts/device")
      .send({ ...browser(), keys: { p256dh: "AAAA", auth: "AAAA" } })
      .expect(400);
    await request(app).get("/api/alerts/key").expect(401);
  });
});
