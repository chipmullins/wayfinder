import { createECDH, hkdfSync } from "node:crypto";
import { sendNotification } from "web-push";
import { config } from "../config.js";
import { isPhone, pushToPhone } from "./phones.js";

export interface Alert {
  title: string;
  body: string;
  tag: string;
  url: string;
  expires: number;
  waypoint?: string;
}
export interface Device {
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
}

/**
 * Push services want every message signed by the same key pair. It's derived from the
 * server's secret, so there is nothing extra to set up or to store in the database.
 */
function keyPair() {
  const pair = createECDH("prime256v1");
  // Keep this label as it is. A different one means new keys, and every browser would have to turn alerts on again.
  pair.setPrivateKey(Buffer.from(hkdfSync("sha256", config.encryptionKey, "", "wayfinder web push v1", 32)));
  return { publicKey: pair.getPublicKey("base64url"), privateKey: pair.getPrivateKey("base64url") };
}
const keys = keyPair();
export const publicKey = keys.publicKey;

// Push services want a way to reach whoever runs the server. A local copy has no public address to give.
const subject = config.APP_ORIGIN.startsWith("https:") ? config.APP_ORIGIN : "mailto:nobody@example.com";

const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/,
  /\.push\.apple\.com$/,
];

/** Browsers tell us where to send alerts, so only accept the browser makers' own servers. */
export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const url = new URL(endpoint);
  return url.protocol === "https:" && !url.port && !url.username && PUSH_HOSTS.some((host) => host.test(url.hostname));
}

/** Returns false when the browser or phone no longer takes alerts, so it can be forgotten. */
export async function push(device: Device, alert: Alert): Promise<boolean> {
  if (isPhone(device.endpoint)) return pushToPhone(device.endpoint, alert);
  if (!device.p256dh || !device.auth) return false;
  try {
    await sendNotification(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(alert),
      {
        vapidDetails: { subject, ...keys },
        // No use telling someone about something that's over.
        TTL: Math.max(0, Math.round((alert.expires - Date.now()) / 1000)),
        urgency: "high",
        timeout: 10_000,
      },
    );
    return true;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return false;
    throw err;
  }
}
