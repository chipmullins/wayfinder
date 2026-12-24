import express from "express";
import { accountData, publicData, publicLists } from "./data.js";
import { sampleIcon } from "./icon.js";
import { floors, sampleTile } from "./map.js";

const key = (n: string) => `${n.repeat(8)}-AAAA-AAAA-AAAA-${"A".repeat(20)}-AAAA-AAAA-AAAA-${"A".repeat(12)}`;
const ALL = [
  "account",
  "builds",
  "characters",
  "guilds",
  "inventories",
  "progression",
  "pvp",
  "tradingpost",
  "unlocks",
  "wallet",
];

export const mockKeys: Record<string, string[]> = {
  [key("A")]: ALL,
  [key("B")]: ["account", "wallet"],
};
export const [FULL_KEY, LIMITED_KEY] = Object.keys(mockKeys) as [string, string];
export const UNKNOWN_KEY = key("C");

/** Stands in for api.guildwars2.com and render.guildwars2.com. */
export function createMockApi() {
  const app = express();
  const requests: string[] = [];
  const broken = new Set<string>();
  const changed = new Map<string, unknown>();

  app.use((req, res, next) => {
    requests.push(req.path);
    if (broken.has(req.path)) return void res.status(503).json({ text: "API not active" });
    next();
  });
  app.get("/file/:signature/:file", (req, res) => {
    res.type("png").send(sampleIcon(parseInt(req.params.file, 10)));
  });
  app.get("/1/1/:zoom/:x/:file", (req, res) => {
    if (req.params.x === "0") return void res.status(404).end();
    res.type("jpg").send(sampleTile);
  });
  app.get("/v2/guild/:id", (req, res) => void res.json({ id: req.params.id, name: "Dawnwatch", tag: "DAWN" }));
  app.get("/v2/continents/1/floors/:floor", (req, res) => {
    if (!floors[req.params.floor]) return void res.status(404).json({ text: "no such id" });
    res.json(floors[req.params.floor]);
  });
  app.use((req, res) => {
    const kind = req.path.replace("/v2/", "");
    if (publicLists[kind]) return void res.json(publicLists[kind]);
    if (publicData[kind]) {
      if (!req.query.ids) return void res.json(publicData[kind].map((entry) => entry.id));
      const ids = String(req.query.ids).split(",");
      if (ids.length > 200)
        return void res.status(400).json({ text: "id list too long; this endpoint is limited to 200 ids at once" });
      const found = publicData[kind].filter((entry) => ids.includes(String(entry.id)));
      if (!found.length) return void res.status(404).json({ text: "all ids provided are invalid" });
      return void res.status(found.length < ids.length ? 206 : 200).json(found);
    }
    const permissions = mockKeys[req.headers.authorization?.replace("Bearer ", "") ?? ""];
    if (!permissions) return void res.status(401).json({ text: "Invalid access token" });
    if (req.path === "/v2/tokeninfo") return void res.json({ id: "TOKEN", name: "Mistlog", permissions });
    const entry = accountData[req.path];
    if (!entry) return void res.status(404).json({ text: "no such endpoint" });
    if (entry.needs && !permissions.includes(entry.needs))
      return void res.status(403).json({ text: `requires scope ${entry.needs}` });
    const body = changed.get(req.path) ?? entry.body();
    if (req.query.page === undefined) return void res.json(body);
    const size = Number(req.query.page_size);
    const start = Number(req.query.page) * size;
    res
      .set("X-Page-Total", String(Math.ceil((body as unknown[]).length / size) || 1))
      .json((body as unknown[]).slice(start, start + size));
  });
  return { app, requests, broken, changed };
}
