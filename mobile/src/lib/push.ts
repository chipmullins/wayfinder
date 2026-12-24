import * as Clipboard from "expo-clipboard";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { useEffect, useSyncExternalStore } from "react";
import { AppState, Linking, Platform } from "react-native";
import { api, queryClient } from "./api";
import { ALL_TOPICS, getPrefs, setPrefs, type Prefs, type Topic } from "./prefs";
import { toast } from "./overlay";

const EVENT = "event";
const COPY = "copy";
const LATER = "later";
const CHANNEL = "alerts";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Has to be done before an alert arrives, so its buttons and sound are known. */
export async function prepareAlerts() {
  await Notifications.setNotificationCategoryAsync(EVENT, [
    { identifier: COPY, buttonTitle: "Copy waypoint", options: { opensAppToForeground: true } },
    { identifier: LATER, buttonTitle: "Remind me in 5 minutes", options: { opensAppToForeground: true } },
  ]);
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: "Alerts",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export type AlertState = "off" | "saving" | "on" | "blocked" | "unavailable" | "failed";
let state: AlertState = "off";
let endpoint: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function setState(next: AlertState) {
  state = next;
  listeners.forEach((listener) => listener());
}
export const useAlertState = () => useSyncExternalStore(subscribe, () => state);

async function getEndpoint(): Promise<string> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

let running = Promise.resolve();
/** Tells the server what this phone wants. Changes made quickly after each other are saved in order. */
export function saveAlerts(): Promise<void> {
  running = running.then(register);
  return running;
}

async function register() {
  const { alerts, lead, topics } = getPrefs();
  setState("saving");
  try {
    if (!alerts || (!lead && !topics.length)) {
      if (endpoint) await api("/alerts/device", "DELETE", { endpoint });
      endpoint = null;
      return setState("off");
    }
    // A simulator has no address that Apple or Google can deliver to.
    if (!Device.isDevice) return setState("unavailable");
    if (!(await Notifications.getPermissionsAsync()).granted) return setState("blocked");
    endpoint = await getEndpoint();
    await api("/alerts/device", "PUT", { endpoint, leadMinutes: lead || null, topics });
    setState("on");
  } catch (err) {
    console.warn("Couldn't set up alerts:", err);
    setState("failed");
  }
}

/** Asks for permission the first time. After a no, only the phone's own settings can change it. */
export async function turnOnAlerts() {
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  setPrefs({ alerts: true });
  await saveAlerts();
}

export async function changeAlerts(change: Partial<Pick<Prefs, "lead" | "topics">>) {
  setPrefs(change);
  if (getPrefs().alerts) await saveAlerts();
  else await turnOnAlerts();
}

export async function turnOffAlerts() {
  setPrefs({ alerts: false });
  await saveAlerts();
}

export function setTopic(topic: Topic, on: boolean) {
  const { alerts, topics } = getPrefs();
  // Starting from a switch that shows off means only that one was asked for.
  if (!alerts) return changeAlerts({ lead: 0, topics: on ? [topic] : [] });
  const others = topics.filter((other) => other !== topic);
  return changeAlerts({ topics: on ? [...others, topic] : others });
}

export const startWithEverything = () => changeAlerts({ lead: 10, topics: ALL_TOPICS });

export const sendTest = () => api("/alerts/test", "POST", { endpoint: endpoint ?? "" });
export const openPhoneSettings = () => Linking.openSettings();

/** Addresses in alerts are the website's, so find the screen that matches. */
export function screenFor(url: string): Href {
  const [path = "/", query = ""] = url.split("?");
  const event = new URLSearchParams(query).get("event");
  switch (path) {
    case "/dailies":
      return { pathname: "/", params: { view: "dailies" } };
    case "/weeklies":
      return { pathname: "/", params: { view: "weeklies" } };
    case "/raids-dungeons":
      return { pathname: "/", params: { view: "raids" } };
    case "/events":
      return "/events";
    case "/map":
      return event ? { pathname: "/map", params: { event } } : "/map";
    case "/trading-post":
      return "/trade";
    case "/birthdays":
      return "/account/birthdays";
    default:
      return "/";
  }
}

export async function copyWaypoint(waypoint: string) {
  await Clipboard.setStringAsync(waypoint);
  toast("Copied. Paste it in game chat.");
}

async function answer({ actionIdentifier, notification }: Notifications.NotificationResponse) {
  const { content } = notification.request;
  const { url, waypoint } = (content.data ?? {}) as { url?: string; waypoint?: string };
  void queryClient.invalidateQueries({ queryKey: ["alerts"] });
  if (actionIdentifier === LATER) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: content.title,
        body: "You asked to be reminded.",
        data: content.data,
        categoryIdentifier: EVENT,
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 300, channelId: CHANNEL },
    });
    return toast("You'll be reminded in 5 minutes.");
  }
  if (actionIdentifier === COPY && waypoint) await copyWaypoint(waypoint);
  if (url) router.navigate(screenFor(url));
}

/** Sits in the signed-in part of the app, so an alert that opens the app has a screen to go to. */
export function useAlerts() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    Notifications.clearLastNotificationResponse();
    void answer(response);
  }, [response]);

  useEffect(() => {
    if (getPrefs().alerts) void saveAlerts();
    const arrived = Notifications.addNotificationReceivedListener(
      () => void queryClient.invalidateQueries({ queryKey: ["alerts"] }),
    );
    const renewed = Notifications.addPushTokenListener(() => {
      if (getPrefs().alerts && state === "on") void saveAlerts();
    });
    // Permission may have been given in the phone's settings meanwhile.
    const back = AppState.addEventListener("change", (next) => {
      if (next === "active" && state === "blocked") void saveAlerts();
    });
    return () => {
      arrived.remove();
      renewed.remove();
      back.remove();
      endpoint = null;
      setState("off");
    };
  }, []);
}
