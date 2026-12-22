import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { checkPassword } from "../auth/passwords.js";
import { createResetLink } from "../auth/resets.js";
import { requireAdmin } from "../auth/sessions.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import { FILTERS, SORTS, listUsers, recentLog, stats, userDetail } from "../views/admin.js";

const listQuery = z.object({
  q: z.string().trim().max(100).default(""),
  filter: z.enum(FILTERS).default("all"),
  sort: z.enum(SORTS).default("newest"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});

const logEntry = (action: string, admin: User, target: User): Prisma.AdminLogCreateArgs => ({
  data: { action, adminName: admin.displayName, targetId: target.id, targetName: target.displayName },
});

async function findUser(req: Request): Promise<User> {
  const id = z.uuid().safeParse(req.params.userId);
  const user = id.success ? await db.user.findUnique({ where: { id: id.data } }) : null;
  if (!user) throw new HttpError(404, "User not found.");
  return user;
}

/** Admins can't act on themselves or on each other, so there's always one left and none can take over another. */
async function findPlayer(req: Request): Promise<User> {
  const user = await findUser(req);
  if (user.id === req.user!.id) throw new HttpError(400, "Use Settings to change your own account.");
  if (user.isAdmin) throw new HttpError(400, "Remove their admin role first.");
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

  admin.get("/users", async (req, res) => {
    res.json(await listUsers(listQuery.parse(req.query)));
  });

  admin.get("/users/:userId", async (req, res) => {
    res.json({ user: await userDetail((await findUser(req)).id) });
  });

  admin.post("/users/:userId/reset-link", attempts, async (req, res) => {
    const user = await findPlayer(req);
    await confirmPassword(req);
    const link = await createResetLink(user.id);
    await db.adminLog.create(logEntry("reset-link", req.user!, user));
    res.json(link);
  });

  admin.post("/users/:userId/sign-out", async (req, res) => {
    const user = await findPlayer(req);
    await db.$transaction([
      db.session.deleteMany({ where: { userId: user.id } }),
      db.adminLog.create(logEntry("sign-out", req.user!, user)),
    ]);
    res.json({ ok: true });
  });

  admin.put("/users/:userId/suspended", async (req, res) => {
    const { suspended } = z.object({ suspended: z.boolean() }).parse(req.body);
    const user = await findPlayer(req);
    if (suspended !== (user.suspendedAt !== null)) {
      await db.$transaction([
        db.user.update({ where: { id: user.id }, data: { suspendedAt: suspended ? new Date() : null } }),
        db.session.deleteMany({ where: { userId: user.id } }),
        db.adminLog.create(logEntry(suspended ? "suspend" : "unsuspend", req.user!, user)),
      ]);
    }
    res.json({ ok: true });
  });

  admin.put("/users/:userId/admin", attempts, async (req, res) => {
    const { isAdmin } = z.object({ isAdmin: z.boolean() }).parse(req.body);
    const user = await findUser(req);
    if (user.id === req.user!.id) throw new HttpError(400, "You can't change your own admin role.");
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
    const user = await findPlayer(req);
    await confirmPassword(req);
    await db.$transaction([
      db.user.deleteMany({ where: { id: user.id } }),
      db.adminLog.create(logEntry("delete", req.user!, user)),
    ]);
    res.json({ ok: true });
  });
  return admin;
}
