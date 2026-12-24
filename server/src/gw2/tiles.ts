import path from "node:path";
import { Router } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { keepImage } from "./images.js";

const DAY = 86_400_000;
/** The world is 81,920 by 114,688 units, and the closest zoom shows 256 of them on each 256 pixel tile. */
const WORLD = { width: 81_920, height: 114_688 };
const MAX_ZOOM = 7;

/** ArenaNet has no tiles for the empty edges of the world. Remembered so we don't keep asking. */
const missing = new Map<string, number>();

export const tiles = Router();

tiles.get("/:zoom/:x/:file", async (req, res) => {
  const [zoom, x, y] = [req.params.zoom, req.params.x, req.params.file.replace(/\.jpg$/, "")].map((part) =>
    /^(0|[1-9]\d{0,2})$/.test(part) ? Number(part) : NaN,
  ) as [number, number, number];
  const span = 256 * 2 ** (MAX_ZOOM - zoom);
  // NaN fails every comparison, so junk ends up here too.
  if (!(zoom <= MAX_ZOOM && x * span < WORLD.width && y * span < WORLD.height))
    throw new HttpError(404, "No map there.");

  const name = `${zoom}/${x}/${y}.jpg`;
  const root = path.resolve(config.ICON_CACHE_DIR, "tiles");
  if (Date.now() - (missing.get(name) ?? 0) < DAY) throw new HttpError(404, "No map there.");
  try {
    // Game updates redraw parts of the map, so tiles get checked again now and then.
    const url = new URL(`/1/1/${name}`, config.GW2_TILE_BASE);
    await keepImage(url, "image/jpeg", path.join(root, name), 30 * DAY);
  } catch (err) {
    if (err instanceof HttpError && err.status === 404) missing.set(name, Date.now());
    throw err;
  }
  res.sendFile(name, { root, maxAge: "7d", dotfiles: "allow" });
});
