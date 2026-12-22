import { randomBytes } from "node:crypto";
import { config } from "../config.js";
import { db } from "../lib/db.js";
import { hashToken } from "./sessions.js";

const LIFETIME = 24 * 3_600_000;

/** Makes a link that sets a new password once. Any earlier link for this player stops working. */
export async function createResetLink(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + LIFETIME);
  await db.$transaction([
    db.passwordReset.deleteMany({ where: { userId } }),
    db.passwordReset.create({ data: { id: hashToken(token), userId, expiresAt } }),
  ]);
  // Browsers don't send the part after #, so the token stays out of server logs.
  return { url: `${new URL(config.APP_ORIGIN).origin}/reset#${token}`, expiresAt };
}

/** Uses up the link, sets the password and signs the player out everywhere. */
export async function claimReset(token: string, passwordHash: string): Promise<boolean> {
  const id = hashToken(token);
  return db.$transaction(async (tx) => {
    const reset = await tx.passwordReset.findUnique({ where: { id } });
    // The delete decides who wins if the link is used twice at once.
    const { count } = await tx.passwordReset.deleteMany({ where: { id, expiresAt: { gt: new Date() } } });
    if (!reset || !count) return false;
    await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
    await tx.session.deleteMany({ where: { userId: reset.userId } });
    return true;
  });
}
