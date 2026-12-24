import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { LEADS, TOPICS, sendTo } from "../alerts/alerts.js";
import { isPhone } from "../alerts/phones.js";
import { isPushService, publicKey } from "../alerts/push.js";
import { requireUser } from "../auth/sessions.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

const MAX_DEVICES = 10;

const base64url = (bytes: number) =>
  z.base64url().refine((v) => Buffer.from(v, "base64url").length === bytes, "That browser's alert keys look wrong.");
const endpoint = z.string().max(1000).refine(isPushService, "Alerts don't work in this browser.");
const wanted = {
  leadMinutes: z.literal(LEADS).nullable(),
  topics: z.array(z.enum(TOPICS)).max(TOPICS.length).default([]),
};
const browser = z.object({ endpoint, keys: z.object({ p256dh: base64url(65), auth: base64url(16) }), ...wanted });
const phone = z.object({ endpoint: z.string().max(200).refine(isPhone), ...wanted });

export const alertRoutes = Router();
alertRoutes.use(requireUser);

alertRoutes.get("/key", (_req, res) => {
  res.json({ publicKey });
});

alertRoutes.put("/device", async (req, res) => {
  const body = isPhone(String(req.body?.endpoint)) ? phone.parse(req.body) : browser.parse(req.body);
  const { endpoint, leadMinutes, topics } = body;
  const keys = "keys" in body ? (body as z.infer<typeof browser>).keys : { p256dh: null, auth: null };
  const sessionId = req.sessionId!;
  const others = await db.pushDevice.count({ where: { session: { userId: req.user!.id }, NOT: { endpoint } } });
  if (others >= MAX_DEVICES) throw new HttpError(400, `Alerts can go to up to ${MAX_DEVICES} devices.`);
  const details = { sessionId, ...keys, leadMinutes, topics };
  // A browser has one endpoint, so whoever signed in there last gets the alerts.
  await db.pushDevice.upsert({ where: { endpoint }, create: { endpoint, ...details }, update: details });
  res.json({ ok: true });
});

alertRoutes.delete("/device", async (req, res) => {
  const body = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
  await db.pushDevice.deleteMany({ where: { endpoint: body.endpoint, session: { userId: req.user!.id } } });
  res.json({ ok: true });
});

/** The last month of alerts, newest first. */
alertRoutes.get("/sent", async (req, res) => {
  const userId = req.user!.id;
  const [alerts, unread] = await Promise.all([
    db.sentAlert.findMany({ where: { userId }, orderBy: { sentAt: "desc" }, take: 100, omit: { userId: true } }),
    db.sentAlert.count({ where: { userId, readAt: null } }),
  ]);
  res.json({ alerts, unread });
});

alertRoutes.post("/sent/read", async (req, res) => {
  await db.sentAlert.updateMany({ where: { userId: req.user!.id, readAt: null }, data: { readAt: new Date() } });
  res.json({ ok: true });
});

const testLimit = rateLimit({
  windowMs: 60_000,
  limit: 5,
  keyGenerator: (req) => req.user!.id,
  message: { error: "Too many test alerts. Try again in a minute." },
});

alertRoutes.post("/test", testLimit, async (req, res) => {
  const body = z.object({ endpoint: z.string().max(1000) }).parse(req.body);
  const found = await db.pushDevice.findFirst({
    where: { endpoint: body.endpoint, session: { userId: req.user!.id } },
  });
  if (!found) throw new HttpError(404, "Alerts aren't on for this device.");
  await sendTo(found, {
    title: "Alerts are on",
    body: "This is what an alert from Mistlog looks like.",
    tag: "test",
    url: "/events",
    expires: Date.now() + 60_000,
  });
  res.json({ ok: true });
});
