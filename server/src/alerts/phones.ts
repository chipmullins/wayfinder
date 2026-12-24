import type { Alert } from "./push.js";

const EXPO = "https://exp.host/--/api/v2/push";

/** Phones have a token from Expo, which passes alerts on to Apple and Google. */
export const isPhone = (endpoint: string) => /^Expo(nent)?PushToken\[[\w-]{10,100}\]$/.test(endpoint);

type Ticket =
  | { status: "ok"; id: string }
  | { status: "error"; message?: string; details?: { error?: string; expoPushToken?: string } };

async function post<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${EXPO}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Expo answered ${res.status}.`);
  return ((await res.json()) as { data: T }).data;
}

/** Alerts Expo accepted, by receipt id. What Apple and Google said about them is known a little later. */
const waiting = new Map<string, { endpoint: string; sentAt: number }>();

const isGone = (ticket: Ticket) => ticket.status === "error" && ticket.details?.error === "DeviceNotRegistered";

/** Returns false when the app was removed from the phone or its alerts were turned off. */
export async function pushToPhone(endpoint: string, alert: Alert): Promise<boolean> {
  const { title, body, tag, url, waypoint, expires } = alert;
  const ticket = await post<Ticket>("/send", {
    to: endpoint,
    title,
    body,
    sound: "default",
    priority: "high",
    channelId: "alerts",
    // A newer alert with the same tag takes the old one's place. Apple allows 64 characters here.
    collapseId: tag.slice(0, 64),
    tag,
    ttl: Math.max(0, Math.round((expires - Date.now()) / 1000)),
    data: { url, tag, waypoint, expires },
    ...(waypoint ? { categoryId: "event" } : {}),
  });
  if (isGone(ticket)) return false;
  if (ticket.status === "error") throw new Error(ticket.message ?? "Expo turned the alert down.");
  waiting.set(ticket.id, { endpoint, sentAt: Date.now() });
  return true;
}

const RECEIPT_AFTER = 15 * 60_000;
const RECEIPT_LOST = 24 * 60 * 60_000;

/** Asks what became of earlier alerts, and returns the phones that no longer take any. */
export async function gonePhones(now = Date.now()): Promise<string[]> {
  for (const [id, { sentAt }] of waiting) if (sentAt < now - RECEIPT_LOST) waiting.delete(id);
  const ids = [...waiting].filter(([, { sentAt }]) => sentAt <= now - RECEIPT_AFTER).map(([id]) => id);
  const gone: string[] = [];
  for (let i = 0; i < ids.length; i += 300) {
    const receipts = await post<Record<string, Ticket>>("/getReceipts", { ids: ids.slice(i, i + 300) });
    for (const [id, receipt] of Object.entries(receipts)) {
      const endpoint = waiting.get(id)?.endpoint;
      waiting.delete(id);
      if (receipt.status !== "error") continue;
      if (isGone(receipt) && endpoint) gone.push(endpoint);
      else console.warn("An alert didn't arrive:", receipt.message);
    }
  }
  return gone;
}
