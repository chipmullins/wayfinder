import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";
import { checkPassword, hashPassword } from "../auth/passwords.js";
import { claimReset } from "../auth/resets.js";
import { endSession, requireUser, startSession } from "../auth/sessions.js";
import { Prisma, type User } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.").max(254));
const newPassword = z.string().min(10, "Use at least 10 characters.").max(200, "Use at most 200 characters.");
const givenPassword = z.string().min(1, "Enter your password.").max(200);

const signUp = z.object({
  email,
  displayName: z.string().trim().min(1, "Enter a name.").max(40, "Use at most 40 characters."),
  password: newPassword,
});
const signIn = z.object({ email, password: givenPassword });
const changePassword = z.object({ currentPassword: givenPassword, newPassword });
const resetPassword = z.object({ token: z.string().min(1).max(100), newPassword });

const publicUser = (user: User) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  isAdmin: user.isAdmin,
  isSuperAdmin: user.isSuperAdmin,
});

const limitAttempts = () =>
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? ""),
    message: { error: "Too many attempts. Try again in a few minutes." },
  });

export function authRoutes() {
  const auth = Router();
  const attempts = limitAttempts();

  auth.get("/me", (req, res) => {
    res.json({ user: req.user ? publicUser(req.user) : null });
  });

  auth.post("/signup", attempts, async (req, res) => {
    const { password, ...details } = signUp.parse(req.body);
    const passwordHash = await hashPassword(password);
    try {
      const user = await db.user.create({ data: { ...details, passwordHash } });
      const session = await startSession(req, res, user.id);
      res.status(201).json({ user: publicUser(user), ...session });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new HttpError(409, "That email already has an account. Try signing in.");
      }
      throw err;
    }
  });

  auth.post("/signin", attempts, async (req, res) => {
    const { email, password } = signIn.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    if (!(await checkPassword(user?.passwordHash, password)) || !user) {
      throw new HttpError(401, "That email and password don't match.");
    }
    if (user.suspendedAt) throw new HttpError(403, "This account has been suspended.");
    await db.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } });
    const session = await startSession(req, res, user.id);
    res.json({ user: publicUser(user), ...session });
  });

  auth.post("/signout", async (req, res) => {
    await endSession(req, res);
    res.json({ user: null });
  });

  auth.post("/password", requireUser, attempts, async (req, res) => {
    const body = changePassword.parse(req.body);
    if (!(await checkPassword(req.user!.passwordHash, body.currentPassword))) {
      throw new HttpError(403, "Your current password isn't right.");
    }
    const passwordHash = await hashPassword(body.newPassword);
    await db.user.update({ where: { id: req.user!.id }, data: { passwordHash } });
    await db.passwordReset.deleteMany({ where: { userId: req.user!.id } });
    // Sign out everywhere else.
    await db.session.deleteMany({ where: { userId: req.user!.id, NOT: { id: req.sessionId } } });
    res.json({ ok: true });
  });

  auth.post("/reset", attempts, async (req, res) => {
    const { token, newPassword } = resetPassword.parse(req.body);
    if (!(await claimReset(token, await hashPassword(newPassword)))) {
      throw new HttpError(400, "This link has expired or was already used. Ask for a new one.");
    }
    res.json({ ok: true });
  });

  auth.delete("/me", requireUser, attempts, async (req, res) => {
    const { password } = z.object({ password: givenPassword }).parse(req.body);
    if (!(await checkPassword(req.user!.passwordHash, password)))
      throw new HttpError(403, "That password isn't right.");
    await db.user.delete({ where: { id: req.user!.id } });
    await endSession(req, res);
    res.json({ ok: true });
  });
  return auth;
}
