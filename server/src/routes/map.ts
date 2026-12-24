import { Router } from "express";
import { Gw2Error } from "../gw2/client.js";
import { HttpError } from "../lib/errors.js";
import { worldMap } from "../views/map.js";

export const mapRoutes = Router();

mapRoutes.get("/", async (_req, res) => {
  const map = await worldMap().catch((err) => {
    throw err instanceof Gw2Error
      ? new HttpError(503, "The Guild Wars 2 API isn't sending the map right now. Try again later.")
      : err;
  });
  // The same for everyone and only changes with game updates.
  res.set("Cache-Control", "public, max-age=86400").json(map);
});
