import { api } from "./api";

/** What a browser can get alerts about besides starred events. The server has the same list. */
export type Topic = "trades" | "prices" | "news";

export const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const bytes = (base64url: string) =>
  Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));

const sameKey = (a: ArrayBuffer | null, b: Uint8Array) => Boolean(a) && new Uint8Array(a!).join() === b.join();

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration("/sw.js");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Asks the browser for an address that works while Mistlog is closed, and tells the server about it.
 * Returns false when this browser can't do that, so alerts need an open tab.
 */
export async function savePush(leadMinutes: number | null, topics: Topic[]): Promise<boolean> {
  if (!canPush() || Notification.permission !== "granted") return false;
  const { publicKey } = await api<{ publicKey: string }>("/alerts/key");
  const key = bytes(publicKey);
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  let subscription = await pushManager.getSubscription();
  // Subscriptions only work with the key they were made with, and the server's may have changed.
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  await api("/alerts/device", "PUT", { endpoint, keys, leadMinutes, topics });
  return true;
}

export async function removePush() {
  if (!canPush()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await api("/alerts/device", "DELETE", { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

export async function testPush() {
  const subscription = await currentSubscription();
  await api("/alerts/test", "POST", { endpoint: subscription?.endpoint ?? "" });
}
