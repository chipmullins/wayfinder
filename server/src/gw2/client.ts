import { config } from "../config.js";

// Pinned so a change on ArenaNet's side can't reshape responses under us.
const SCHEMA_VERSION = "2022-03-23T19:00:00.000Z";
const TIMEOUT = 20_000;
const MAX_ATTEMPTS = 3;

export class Gw2Error extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  get isBadKey() {
    return (
      (this.status === 401 || this.status === 403 || this.status === 400) &&
      /invalid (access token|key)/i.test(this.message)
    );
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const RATE = config.GW2_REQUESTS_PER_SECOND;
const BURST = RATE * 50;

/** The API allows bursts of 300 calls and 5 a second after that. We stay a little under both. */
class RateLimiter {
  private tokens = BURST;
  // Not Date.now(), which jumps when the computer corrects its clock.
  private updated = performance.now();
  private queue: Promise<void> = Promise.resolve();

  take(): Promise<void> {
    const turn = this.queue.then(async () => {
      this.refill();
      if (this.tokens < 1) {
        await sleep(((1 - this.tokens) / RATE) * 1000);
        this.refill();
      }
      this.tokens -= 1;
    });
    this.queue = turn;
    return turn;
  }

  private refill() {
    const now = performance.now();
    this.tokens = Math.min(BURST, this.tokens + ((now - this.updated) / 1000) * RATE);
    this.updated = now;
  }
}

const limiter = new RateLimiter();

interface Options {
  key?: string;
  params?: Record<string, string>;
}

export async function gw2Get<T>(path: string, options: Options = {}): Promise<T> {
  return (await (await request(path, options)).json()) as T;
}

const PAGE_SIZE = 200;
const MAX_PAGES = 10;

/** Reads a list the API splits into pages, up to 2,000 entries. */
export async function gw2GetPages<T>(path: string, options: Options = {}): Promise<T[]> {
  const page = (n: number) =>
    request(path, { ...options, params: { ...options.params, page: String(n), page_size: String(PAGE_SIZE) } });
  const first = await page(0);
  const pages = Math.min(MAX_PAGES, Number(first.headers.get("x-page-total")) || 1);
  const rest = await Promise.all(
    Array.from({ length: pages - 1 }, async (_, i) => (await (await page(i + 1)).json()) as T[]),
  );
  return [(await first.json()) as T[], ...rest].flat();
}

async function request(path: string, options: Options): Promise<Response> {
  const url = new URL(path, config.GW2_API_BASE);
  for (const [name, value] of Object.entries(options.params ?? {})) url.searchParams.set(name, value);

  const headers: Record<string, string> = {
    "X-Schema-Version": SCHEMA_VERSION,
    "Accept-Language": "en",
  };
  if (options.key) headers.Authorization = `Bearer ${options.key}`;

  for (let attempt = 1; ; attempt++) {
    await limiter.take();
    let res: Response;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT), redirect: "error" });
    } catch {
      if (attempt < MAX_ATTEMPTS) {
        await sleep(attempt * 500);
        continue;
      }
      throw new Gw2Error(0, "Couldn't reach the Guild Wars 2 API.");
    }
    if (res.ok) return res;

    // 503 means ArenaNet switched the endpoint off, so retrying won't help.
    const retryable = res.status === 429 || (res.status >= 500 && res.status !== 503);
    if (retryable && attempt < MAX_ATTEMPTS) {
      await res.body?.cancel();
      await sleep(res.status === 429 ? attempt * 5000 : attempt * 500);
      continue;
    }
    const body = (await res.json().catch(() => null)) as { text?: string } | null;
    throw new Gw2Error(res.status, body?.text ?? `The Guild Wars 2 API answered with status ${res.status}.`);
  }
}
