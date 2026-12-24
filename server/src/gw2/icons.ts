import path from "node:path";
import { Router } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { keepImage } from "./images.js";

const RENDER_URL = /\/file\/([0-9A-F]{40})\/(\d{1,10})\.png$/i;

/** Turns an ArenaNet image address into one served from our own cache. */
export function iconUrl(source: string | undefined): string | null {
  const match = source?.match(RENDER_URL);
  return match ? `/icons/${match[1]!.toUpperCase()}/${match[2]}.png` : null;
}

export const icons = Router();

icons.get("/:signature/:file", async (req, res) => {
  const { signature, file } = req.params;
  const fileId = file.replace(/\.png$/, "");
  if (!/^[0-9A-F]{40}$/.test(signature) || !/^\d{1,10}$/.test(fileId)) throw new HttpError(404, "Icon not found.");

  const name = `${signature}-${fileId}.png`;
  const root = path.resolve(config.ICON_CACHE_DIR);
  const target = path.join(root, signature.slice(0, 2), name);
  await keepImage(new URL(`/file/${signature}/${fileId}.png`, config.GW2_RENDER_BASE), "image/png", target);
  // The signature changes when the picture does, so this never goes stale.
  res.sendFile(path.relative(root, target), { root, maxAge: "1y", immutable: true, dotfiles: "allow" });
});
