import { Router } from "express";
import { z } from "zod";
import { requireUser } from "../auth/sessions.js";
import { eventIds, events } from "../events/schedule.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

/** The timer works without an account. */
export const eventRoutes = Router();

eventRoutes.get("/", async (req, res) => {
  const tracked = req.user ? await db.trackedEvent.findMany({ where: { userId: req.user.id } }) : [];
  // The browser corrects its own clock with serverTime.
  res.json({ serverTime: Date.now(), events, tracked: tracked.map((row) => row.eventId) });
});

eventRoutes.put("/:eventId/tracked", requireUser, async (req, res) => {
  const { tracked } = z.object({ tracked: z.boolean() }).parse(req.body);
  const eventId = String(req.params.eventId);
  if (!eventIds.has(eventId)) throw new HttpError(404, "Event not found.");
  const row = { userId: req.user!.id, eventId };
  if (tracked) await db.trackedEvent.createMany({ data: row, skipDuplicates: true });
  else await db.trackedEvent.deleteMany({ where: row });
  res.json({ tracked });
});

export const achievementRoutes = Router();

achievementRoutes.put("/:achievementId/tracked", requireUser, async (req, res) => {
  const { tracked } = z.object({ tracked: z.boolean() }).parse(req.body);
  const achievementId = z.coerce.number().int().positive().max(2_147_483_647).parse(req.params.achievementId);
  const row = { userId: req.user!.id, achievementId };
  if (tracked) {
    if ((await db.trackedAchievement.count({ where: { userId: row.userId } })) >= 200) {
      throw new HttpError(400, "You can track up to 200 achievements.");
    }
    await db.trackedAchievement.createMany({ data: row, skipDuplicates: true });
  } else {
    await db.trackedAchievement.deleteMany({ where: row });
  }
  res.json({ tracked });
});
