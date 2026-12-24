import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { LEADS, TOPICS, sendTo } from "../alerts/alerts.js";
import { isPushService, publicKey } from "../alerts/push.js";
import { requireUser } from "../auth/sessions.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

const MAX_DEVICES = 10;

const base64url = (bytes: number) =>
  z.base64url().refine((v) => Buffer.from(v, "base64url").length === bytes, "That browser's alert keys look wrong.");
const endpoint = z.string().max(1000).refine(isPushService, "Alerts don't work in this browser.");
const device = z.object({
  endpoint,
  keys: z.object({ p256dh: base64url(65), auth: base64url(16) }),
  leadMinutes: z.literal(LEADS).nullable(),
  topics: z.array(z.enum(TOPICS)).max(TOPICS.length).default([]),
});

export const alertRoutes = Router();
alertRoutes.use(requireUser);

alertRoutes.get("/key", (_req, res) => {
  res.json({ publicKey });
});

alertRoutes.put("/device", async (req, res) => {
  const { endpoint, keys, leadMinutes, topics } = device.parse(req.body);
  const sessionId = req.sessionId!;
  const others = await db.pushDevice.count({ where: { session: { userId: req.user!.id }, NOT: { endpoint } } });
  if (others >= MAX_DEVICES) throw new HttpError(400, `Alerts can go to up to ${MAX_DEVICES} browsers.`);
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
  if (!found) throw new HttpError(404, "Alerts aren't on in this browser.");
  await sendTo(found, {
    title: "Alerts are on",
    body: "This is what an alert from Mistlog looks like.",
    tag: "test",
    url: "/events",
    expires: Date.now() + 60_000,
  });
  res.json({ ok: true });
});
