import { Router } from "express";
import { z } from "zod";
import { requireUser } from "../auth/sessions.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import { currentAnnouncements } from "../views/announcements.js";

export const announcementRoutes = Router();

/** Visitors who aren't signed in see these too. */
announcementRoutes.get("/", async (req, res) => {
  res.json({ announcements: await currentAnnouncements(req.user?.id) });
});

announcementRoutes.post("/:id/dismiss", requireUser, async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const found = id.success && (await db.announcement.findUnique({ where: { id: id.data } }));
  if (!found) throw new HttpError(404, "Announcement not found.");
  await db.dismissal.createMany({ data: { userId: req.user!.id, announcementId: found.id }, skipDuplicates: true });
  res.json({ ok: true });
});
