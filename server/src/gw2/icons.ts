import { randomUUID } from "node:crypto";
import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { config } from "../config.js";
import { HttpError } from "../lib/errors.js";

const RENDER_URL = /\/file\/([0-9A-F]{40})\/(\d{1,10})\.png$/i;
const MAX_BYTES = 2_000_000;

/** Turns an ArenaNet image address into one served from our own cache. */
export function iconUrl(source: string | undefined): string | null {
  const match = source?.match(RENDER_URL);
  return match ? `/icons/${match[1]!.toUpperCase()}/${match[2]}.png` : null;
}

const downloads = new Map<string, Promise<void>>();

async function download(signature: string, fileId: string, target: string) {
  const res = await fetch(new URL(`/file/${signature}/${fileId}.png`, config.GW2_RENDER_BASE), {
    signal: AbortSignal.timeout(15_000),
    redirect: "error",
  });
  if (!res.ok || res.headers.get("content-type")?.split(";")[0] !== "image/png") {
    await res.body?.cancel();
    throw new HttpError(res.status === 404 || res.status === 403 ? 404 : 502, "Icon not available.");
  }
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new HttpError(502, "Icon too large.");
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new HttpError(502, "Icon too large.");
  await mkdir(path.dirname(target), { recursive: true });
  // Write then rename, so nobody is ever served half a file.
  const partial = `${target}.${randomUUID()}`;
  await writeFile(partial, bytes);
  await rename(partial, target);
}

export const icons = Router();

icons.get("/:signature/:file", async (req, res) => {
  const { signature, file } = req.params;
  const fileId = file.replace(/\.png$/, "");
  if (!/^[0-9A-F]{40}$/.test(signature) || !/^\d{1,10}$/.test(fileId)) throw new HttpError(404, "Icon not found.");

  const name = `${signature}-${fileId}.png`;
  const root = path.resolve(config.ICON_CACHE_DIR);
  const target = path.join(root, signature.slice(0, 2), name);
  if (!(await stat(target).catch(() => null))) {
    let job = downloads.get(name);
    if (!job) {
      job = download(signature, fileId, target).finally(() => downloads.delete(name));
      downloads.set(name, job);
    }
    await job.catch((err) => {
      throw err instanceof HttpError ? err : new HttpError(502, "Icon not available.");
    });
  }
  // The signature changes when the picture does, so this never goes stale.
  res.sendFile(path.relative(root, target), { root, maxAge: "1y", immutable: true, dotfiles: "allow" });
});
