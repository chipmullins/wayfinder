import { createHash, randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config.js";
import type { User } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

// Browsers only accept the __Host- prefix over https.
const COOKIE = config.isProduction ? "__Host-wayfinder" : "wayfinder";
const DAY = 86_400_000;
const LIFETIME = 30 * DAY;
// The phone app stays signed in for as long as it's opened now and then.
const APP_LIFETIME = 180 * DAY;
const SEEN_INTERVAL = 60_000;

declare global {
  namespace Express {
    interface Request {
      user?: User;
      sessionId?: string;
    }
  }
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * The phone app keeps its token itself and never uses cookies. A website can't pretend to be the app,
 * because browsers ask permission before sending this header to another site, and we never give it.
 */
const isApp = (req: Request) => req.headers["x-mistlog-app"] !== undefined;

const cookieOptions = {
  httpOnly: true,
  secure: config.isProduction,
  sameSite: "lax",
  path: "/",
} as const;

function readCookie(req: Request): string | undefined {
  for (const pair of (req.headers.cookie ?? "").split(";")) {
    const split = pair.indexOf("=");
    if (split > 0 && pair.slice(0, split).trim() === COOKIE) return pair.slice(split + 1).trim();
  }
  return undefined;
}

function readToken(req: Request): string | undefined {
  if (!isApp(req)) return readCookie(req);
  return req.headers.authorization?.match(/^Bearer ([\w-]+)$/)?.[1];
}

/** Signs a player in. The app gets its token back, and browsers get a cookie. */
export async function startSession(req: Request, res: Response, userId: string): Promise<{ token?: string }> {
  const token = randomBytes(32).toString("base64url");
  await db.session.create({
    data: {
      id: hashToken(token),
      userId,
      expiresAt: new Date(Date.now() + (isApp(req) ? APP_LIFETIME : LIFETIME)),
    },
  });
  if (isApp(req)) return { token };
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: LIFETIME });
  return {};
}

export async function endSession(req: Request, res: Response): Promise<void> {
  if (req.sessionId) await db.session.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(COOKIE, cookieOptions);
}

export async function loadSession(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) return next();
  const session = await db.session.findUnique({
    where: { id: hashToken(token) },
    include: { user: true },
  });
  if (session && session.expiresAt > new Date() && !session.user.suspendedAt) {
    req.user = session.user;
    req.sessionId = session.id;
    if (Date.now() - session.user.lastSeenAt.getTime() > SEEN_INTERVAL) {
      await db.user.updateMany({ where: { id: session.userId }, data: { lastSeenAt: new Date() } });
    }
    if (isApp(req) && session.expiresAt.getTime() < Date.now() + APP_LIFETIME - DAY) {
      const expiresAt = new Date(Date.now() + APP_LIFETIME);
      await db.session.updateMany({ where: { id: session.id }, data: { expiresAt } });
    }
  }
  next();
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, "Please sign in.");
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) throw new HttpError(401, "Please sign in.");
  if (!req.user.isAdmin) throw new HttpError(403, "Only admins can see this.");
  next();
}

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.isAdmin || !req.user.isSuperAdmin) throw new HttpError(403, "Only super admins can do this.");
  next();
}

/** Blocks other sites from making changes with a player's cookie. */
export function requireSameOrigin(req: Request, _res: Response, next: NextFunction) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || isApp(req)) return next();
  if (req.headers.origin !== new URL(config.APP_ORIGIN).origin) {
    throw new HttpError(403, "This request came from an unexpected address.");
  }
  next();
}
