import { Router, type Request } from "express";
import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { recipeBook } from "../goals/recipes.js";
import { readSnapshots } from "../gw2/sync.js";
import type { Item } from "../gw2/types.js";
import { db } from "../lib/db.js";
import { HttpError } from "../lib/errors.js";
import { goalDetail, goalKinds, goalList } from "../views/goals.js";
import { itemView } from "../views/items.js";
import { id, ownAccount, problem } from "./helpers.js";

const MAX_GOALS = 30;
const MAX_RESULTS = 40;
/** Order of the legendaries. Armor goes last because there's so much of it. */
const SHELVES = ["Weapon", "Back", "Trinket", "Relic", "UpgradeComponent", "Armor"];
const quantity = z.number().int().min(1, "Make at least one.").max(250, "You can plan up to 250 at once.");

/** Everything here is about one GW2 account, whose id is in the path. */
export const goals = Router({ mergeParams: true });

async function ownGoal(req: Request) {
  const account = await ownAccount(req);
  const goalId = z.uuid().safeParse(req.params.goalId);
  const goal = goalId.success ? await db.goal.findFirst({ where: { id: goalId.data, gw2AccountId: account.id } }) : null;
  if (!goal) throw new HttpError(404, "Goal not found.");
  return goal;
}

goals.get("/", async (req, res) => {
  const account = await ownAccount(req);
  const [snapshots, rows] = await Promise.all([
    readSnapshots(account.id, goalKinds),
    db.goal.findMany({ where: { gw2AccountId: account.id }, orderBy: { createdAt: "asc" } }),
  ]);
  const error = ["bank", "characters", "wallet"].map((kind) => snapshots.error(kind as "bank")).find(Boolean) ?? null;
  res.json({ problem: problem(error), goals: await goalList(rows, snapshots) });
});

goals.post("/", async (req, res) => {
  const body = z.object({ itemId: id, quantity: quantity.default(1) }).parse(req.body);
  const account = await ownAccount(req);
  if (!(await recipeBook()).has(body.itemId)) throw new HttpError(400, "There's no recipe for that item, so it can't be planned.");
  if ((await db.goal.count({ where: { gw2AccountId: account.id } })) >= MAX_GOALS) throw new HttpError(400, `You can have up to ${MAX_GOALS} goals.`);
  const goal = await db.goal.upsert({
    where: { gw2AccountId_itemId: { gw2AccountId: account.id, itemId: body.itemId } },
    create: { gw2AccountId: account.id, ...body },
    update: {},
  });
  res.status(201).json({ id: goal.id });
});

/** Without a search this lists the legendaries. */
goals.get("/items", async (req, res) => {
  await ownAccount(req);
  const query = z.string().trim().max(80).default("").parse(req.query.q);
  const ids = [...(await recipeBook()).keys()].map(String);
  // % and _ mean something to LIKE, so escape them.
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const isGear = Prisma.sql`"data"->>'type' = ANY(${SHELVES})`;
  const filter = query.length < 2 ? Prisma.sql`"data"->>'rarity' = 'Legendary' AND ${isGear}` : Prisma.sql`"data"->>'name' ILIKE ${pattern}`;
  const rows = await db.$queryRaw<{ data: Item }[]>(Prisma.sql`
    SELECT "data" FROM "GameData"
    WHERE "kind" = 'items' AND "id" = ANY(${ids}) AND ${filter}
    ORDER BY ("data"->>'rarity' = 'Legendary') DESC, length("data"->>'name'), "data"->>'name', "id"
    LIMIT ${query.length < 2 ? 300 : MAX_RESULTS}`);
  if (query.length < 2) rows.sort((a, b) => SHELVES.indexOf(a.data.type) - SHELVES.indexOf(b.data.type) || a.data.name.localeCompare(b.data.name));
  res.json({ items: rows.map(({ data }) => itemView(data.id, data)) });
});

goals.get("/:goalId", async (req, res) => {
  const goal = await ownGoal(req);
  res.json(await goalDetail(goal, await readSnapshots(goal.gw2AccountId, goalKinds)));
});

goals.patch("/:goalId", async (req, res) => {
  const body = z
    .object({
      quantity: quantity.optional(),
      /** One pick at a time: which way to get this item. */
      choice: z.object({ itemId: id, key: z.string().max(300) }).optional(),
    })
    .parse(req.body);
  const goal = await ownGoal(req);
  const choices = { ...(goal.choices as Record<string, string>) };
  if (body.choice) choices[body.choice.itemId] = body.choice.key;
  if (Object.keys(choices).length > 200) throw new HttpError(400, "That's too many changes for one goal.");
  await db.goal.updateMany({ where: { id: goal.id }, data: { quantity: body.quantity, choices } });
  res.json({ ok: true });
});

goals.delete("/:goalId", async (req, res) => {
  const goal = await ownGoal(req);
  await db.goal.deleteMany({ where: { id: goal.id } });
  res.json({ ok: true });
});
