import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { alertEveryone } from "../alerts/alerts.js";
import { checkPassword } from "../auth/passwords.js";
import { createResetLink } from "../auth/resets.js";
import { requireAdmin, requireSuperAdmin } from "../auth/sessions.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import { FILTERS, SORTS, listUsers, recentLog, stats, userDetail } from "../views/admin.js";
import { PLATFORMS, RANGES, analytics, engagement } from "../views/analytics.js";
import { announcementHistory } from "../views/announcements.js";

const listQuery = z.object({
  q: z.string().trim().max(100).default(""),
  filter: z.enum(FILTERS).default("all"),
  sort: z.enum(SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

const timeZone = z.string().refine((tz) => {
  try {
    return Boolean(new Intl.DateTimeFormat("en", { timeZone: tz }));
  } catch {
    return false;
  }
}, "That time zone isn't known.");

const analyticsQuery = z.object({
  days: z.coerce.number().pipe(z.literal(RANGES)).default(30),
  platform: z.enum(PLATFORMS).default("all"),
  tz: timeZone.default("UTC"),
});

const later = z.iso
  .datetime({ offset: true })
  .transform((time) => new Date(time))
  .refine((time) => time > new Date(), "Pick a time that hasn't passed yet.")
  .nullable()
  .default(null);

const announcement = z.object({
  kind: z.enum(["info", "maintenance"]),
  title: z.string().trim().min(1, "Enter a title.").max(80, "Use at most 80 characters for the title."),
  body: z.string().trim().max(500, "Use at most 500 characters.").default(""),
  happensAt: later,
  endsAt: later,
  push: z.boolean().default(false),
});

/** Alerts can't show a clock time, because we don't know which time zone each device is in. */
function startsIn(time: Date | null): string {
  if (!time) return "";
  const minutes = Math.max(1, Math.round((time.getTime() - Date.now()) / 60_000));
  const [count, unit] =
    minutes < 90
      ? [minutes, "minute"]
      : minutes < 2880
        ? [Math.round(minutes / 60), "hour"]
        : [Math.round(minutes / 1440), "day"];
  return `Starts in about ${count} ${unit}${count === 1 ? "" : "s"}.`;
}

const logEntry = (action: string, admin: User, target: User): Prisma.AdminLogCreateArgs => ({
  data: { action, adminName: admin.displayName, targetId: target.id, targetName: target.displayName },
});

async function findUser(req: Request): Promise<User> {
  const id = z.uuid().safeParse(req.params.userId);
  const user = id.success ? await db.user.findUnique({ where: { id: id.data } }) : null;
  if (!user) throw new HttpError(404, "User not found.");
  return user;
}

/**
 * Admins look after players, and super admins look after admins too. Nobody can act on themselves or on a super
 * admin here, so there's always one left and none can take over another. The server's admin command can.
 */
async function findManaged(req: Request): Promise<User> {
  const user = await findUser(req);
  if (user.id === req.user!.id) throw new HttpError(400, "Use Settings to change your own account.");
  if (user.isSuperAdmin) throw new HttpError(403, "Super admins can only be changed from the server.");
  if (user.isAdmin && !req.user!.isSuperAdmin) throw new HttpError(403, "Only super admins can manage other admins.");
  return user;
}

/** Asked again for anything that can't be undone or gives someone access, in case a browser was left signed in. */
async function confirmPassword(req: Request) {
  const { password } = z.object({ password: z.string().min(1, "Enter your password.").max(200) }).parse(req.body);
  if (!(await checkPassword(req.user!.passwordHash, password))) throw new HttpError(403, "That password isn't right.");
}

export function adminRoutes() {
  const admin = Router();
  admin.use(requireAdmin);

  const attempts = rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    skipSuccessfulRequests: true,
    keyGenerator: (req) => req.user!.id,
    message: { error: "Too many attempts. Try again in a few minutes." },
  });

  admin.get("/stats", async (_req, res) => {
    res.json(await stats());
  });

  admin.get("/log", async (_req, res) => {
    res.json({ log: await recentLog() });
  });

  admin.get("/analytics", async (req, res) => {
    const { days, platform, tz } = analyticsQuery.parse(req.query);
    res.json(await analytics(days, platform, tz));
  });

  admin.get("/engagement", async (_req, res) => {
    res.json(await engagement());
  });

  admin.get("/announcements", async (_req, res) => {
    const devices = await db.pushDevice.count({ where: { topics: { has: "news" } } });
    res.json({ announcements: await announcementHistory(), devices });
  });

  admin.post("/announcements", async (req, res) => {
    const { push, ...details } = announcement.parse(req.body);
    const adminName = req.user!.displayName;
    const created = await db.announcement.create({ data: { ...details, adminName } });
    await db.adminLog.create({
      data: { action: "announce", adminName, targetId: created.id, targetName: created.title },
    });
    if (push) {
      const alertedDevices = await alertEveryone("news", {
        title: created.title,
        body: [startsIn(created.happensAt), created.body].filter(Boolean).join(" ") || "Open Mistlog to read more.",
        tag: `announcement-${created.id}`,
        url: "/",
        expires: (created.endsAt ?? new Date(Date.now() + 86_400_000)).getTime(),
      });
      await db.announcement.update({ where: { id: created.id }, data: { alertedDevices } });
    }
    res.status(201).json({ id: created.id });
  });

  admin.post("/announcements/:id/end", async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    const found = id.success && (await db.announcement.findUnique({ where: { id: id.data } }));
    if (!found) throw new HttpError(404, "Announcement not found.");
    const now = new Date();
    if (!found.endsAt || found.endsAt > now) {
      await db.$transaction([
        db.announcement.update({ where: { id: found.id }, data: { endsAt: now } }),
        db.adminLog.create({
          data: {
            action: "end-announcement",
            adminName: req.user!.displayName,
            targetId: found.id,
            targetName: found.title,
          },
        }),
      ]);
    }
    res.json({ ok: true });
  });

  admin.get("/users", async (req, res) => {
    res.json(await listUsers(listQuery.parse(req.query)));
  });

  admin.get("/users/:userId", async (req, res) => {
    res.json({ user: await userDetail((await findUser(req)).id, req.user!) });
  });

  admin.post("/users/:userId/reset-link", attempts, async (req, res) => {
    const user = await findManaged(req);
    await confirmPassword(req);
    const link = await createResetLink(user.id);
    await db.adminLog.create(logEntry("reset-link", req.user!, user));
    res.json(link);
  });

  admin.post("/users/:userId/sign-out", async (req, res) => {
    const user = await findManaged(req);
    await db.$transaction([
      db.session.deleteMany({ where: { userId: user.id } }),
      db.adminLog.create(logEntry("sign-out", req.user!, user)),
    ]);
    res.json({ ok: true });
  });

  admin.put("/users/:userId/suspended", async (req, res) => {
    const { suspended } = z.object({ suspended: z.boolean() }).parse(req.body);
    const user = await findManaged(req);
    if (suspended !== (user.suspendedAt !== null)) {
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { suspendedAt: suspended ? new Date() : null } }),
        db.session.deleteMany({ where: { userId: user.id } }),
        db.adminLog.create(logEntry(suspended ? "suspend" : "unsuspend", req.user!, user)),
      ]);
    }
    res.json({ ok: true });
  });

  admin.put("/users/:userId/admin", requireSuperAdmin, attempts, async (req, res) => {
    const { isAdmin } = z.object({ isAdmin: z.boolean() }).parse(req.body);
    const user = await findManaged(req);
    if (isAdmin && user.suspendedAt) throw new HttpError(400, "Lift the suspension first.");
    await confirmPassword(req);
    if (isAdmin !== user.isAdmin) {
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { isAdmin } }),
        db.adminLog.create(logEntry(isAdmin ? "make-admin" : "remove-admin", req.user!, user)),
      ]);
    }
    res.json({ ok: true });
  });

  admin.delete("/users/:userId", attempts, async (req, res) => {
    const user = await findManaged(req);
    await confirmPassword(req);
    await db.$transaction([
      db.user.deleteMany({ where: { id: user.id } }),
      db.adminLog.create(logEntry("delete", req.user!, user)),
    ]);
    res.json({ ok: true });
  });
  return admin;
}
