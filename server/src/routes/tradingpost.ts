import { Router } from "express";
import { z } from "zod";
import { SIDES, currentPrice, isReached, type Side } from "../alerts/watches.js";
import { requireUser } from "../auth/sessions.js";
import { Prisma } from "../generated/prisma/client.js";
import { lookup } from "../gw2/gamedata.js";
import { tradeableIds, tradingPostPrices } from "../gw2/prices.js";
import type { Item } from "../gw2/types.js";
import { coins } from "../lib/coins.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import { itemView } from "../views/items.js";
import { id } from "./helpers.js";

const MAX_WATCHES = 100;
const MAX_RESULTS = 30;

export const tradingPostRoutes = Router();
tradingPostRoutes.use(requireUser);

tradingPostRoutes.get("/items", async (req, res) => {
  const query = z.string().trim().min(2).max(80).parse(req.query.q);
  // % and _ mean something to LIKE, so escape them.
  const escaped = query.replace(/[\\%_]/g, "\\$&");
  const rows = await db.$queryRaw<{ data: Item }[]>(Prisma.sql`
    SELECT "data" FROM "GameData"
    WHERE "kind" = 'items' AND "id" = ANY(${await tradeableIds()}) AND "data"->>'name' ILIKE ${`%${escaped}%`}
    ORDER BY ("data"->>'name' ILIKE ${`${escaped}%`}) DESC, length("data"->>'name'), "data"->>'name', "id"
    LIMIT ${MAX_RESULTS}`);
  const prices = await tradingPostPrices(rows.map(({ data }) => data.id));
  res.json({
    items: rows.map(({ data }) => ({ ...itemView(data.id, data), price: prices.get(data.id) ?? null })),
  });
});

tradingPostRoutes.get("/watches", async (req, res) => {
  const watches = await db.priceWatch.findMany({ where: { userId: req.user!.id }, orderBy: { createdAt: "desc" } });
  const ids = watches.map((watch) => watch.itemId);
  const [items, prices] = await Promise.all([lookup("items", ids), tradingPostPrices(ids)]);
  res.json({
    watches: watches.map((watch) => ({
      id: watch.id,
      item: itemView(watch.itemId, items.get(String(watch.itemId))),
      side: watch.side,
      price: watch.price,
      current: currentPrice(watch.side as Side, prices.get(watch.itemId)),
      reachedAt: watch.reachedAt,
    })),
  });
});

/** Adds a watch, or changes the price of the one that's there and starts it again. */
tradingPostRoutes.put("/watches", async (req, res) => {
  const { itemId, side, price } = z
    .object({
      itemId: id,
      side: z.enum(SIDES),
      price: z.number().int().min(1, "Enter a price.").max(2_000_000_000, "That price is too high."),
    })
    .parse(req.body);
  const userId = req.user!.id;
  const current = (await tradingPostPrices([itemId])).get(itemId);
  if (!current) throw new HttpError(400, "That item isn't sold on the Trading Post.");
  if (isReached(side, price, current)) {
    const now = coins(currentPrice(side, current)!);
    throw new HttpError(
      400,
      side === "buy" ? `It's already listed for ${now}.` : `The highest offer is already ${now}.`,
    );
  }
  const others = await db.priceWatch.count({ where: { userId, NOT: { itemId, side } } });
  if (others >= MAX_WATCHES) throw new HttpError(400, `You can watch up to ${MAX_WATCHES} prices.`);
  await db.priceWatch.upsert({
    where: { userId_itemId_side: { userId, itemId, side } },
    create: { userId, itemId, side, price },
    update: { price, reachedAt: null },
  });
  res.json({ ok: true });
});

tradingPostRoutes.delete("/watches/:watchId", async (req, res) => {
  const watchId = z.uuid().safeParse(req.params.watchId);
  if (watchId.success) await db.priceWatch.deleteMany({ where: { id: watchId.data, userId: req.user!.id } });
  res.json({ ok: true });
});
