import { randomUUID } from "node:crypto";
import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../lib/errors.js";

const MAX_BYTES = 2_000_000;
const downloads = new Map<string, Promise<void>>();

async function download(url: URL, type: string, target: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: "error" });
  if (!res.ok || res.headers.get("content-type")?.split(";")[0] !== type) {
    await res.body?.cancel();
    throw new HttpError(res.status === 404 || res.status === 403 ? 404 : 502, "Image not available.");
  }
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) throw new HttpError(502, "Image too large.");
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length > MAX_BYTES) throw new HttpError(502, "Image too large.");
  await mkdir(path.dirname(target), { recursive: true });
  // Write then rename, so nobody is ever served half a file.
  const partial = `${target}.${randomUUID()}`;
  await writeFile(partial, bytes);
  await rename(partial, target);
}

/** Makes sure our own copy of an image exists. An old copy still counts when a newer one can't be fetched. */
export async function keepImage(url: URL, type: string, target: string, maxAge = Infinity): Promise<void> {
  const saved = await stat(target).catch(() => null);
  if (saved && Date.now() - saved.mtimeMs < maxAge) return;
  let job = downloads.get(target);
  if (!job) {
    job = download(url, type, target).finally(() => downloads.delete(target));
    downloads.set(target, job);
  }
  await job.catch((err) => {
    if (saved) return;
    throw err instanceof HttpError ? err : new HttpError(502, "Image not available.");
  });
}
