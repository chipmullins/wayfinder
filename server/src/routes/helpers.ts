import type { Request } from "express";
import { z } from "zod";
import type { Gw2Account } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";

export const id = z.coerce.number().int().positive().max(2_147_483_647);

export async function ownAccount(req: Request): Promise<Gw2Account> {
  const accountId = z.uuid().safeParse(req.params.accountId);
  const account = accountId.success
    ? await db.gw2Account.findFirst({ where: { id: accountId.data, userId: req.user!.id } })
    : null;
  if (!account) throw new HttpError(404, "Account not found.");
  return account;
}

/** Why a section is empty, in words a player can act on. */
export function problem(error: string | null): string | null {
  if (!error) return null;
  const permission = error.match(/^permission:(.*)/)?.[1];
  return permission
    ? `Your API key is missing the "${permission}" permission.`
    : `Showing older data. The GW2 API said: ${error}`;
}
