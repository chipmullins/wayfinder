import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { removePush, savePush, testPush, type Topic } from "../lib/push";

const LEAD_KEY = "wayfinder.reminder";
const TOPICS_KEY = "wayfinder.alerts";
export const readLead = () => Number(localStorage.getItem(LEAD_KEY) ?? 0);
export const readTopics = () => (localStorage.getItem(TOPICS_KEY)?.split(",").filter(Boolean) ?? []) as Topic[];

type AlertState = "off" | "saving" | "push" | "tab" | "blocked" | "failed";
let state: AlertState = "off";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const notify = () => listeners.forEach((listener) => listener());
function setState(next: AlertState) {
  state = next;
  notify();
}

/** True while this browser gets its alerts from the server, so the page doesn't send them a second time. */
export const isPushing = () => state === "push";

async function register() {
  const lead = readLead();
  const topics = readTopics();
  setState("saving");
  try {
    if (!lead && !topics.length) {
      await removePush();
      return setState("off");
    }
    const pushed = await savePush(lead || null, topics);
    const blocked = "Notification" in window && Notification.permission === "denied";
    setState(pushed ? "push" : blocked ? "blocked" : "tab");
  } catch {
    setState("failed");
  }
}

async function askAndRegister(wanted: boolean) {
  if (wanted && "Notification" in window && Notification.permission === "default")
    await Notification.requestPermission();
  await register();
}

async function setLead(minutes: number) {
  localStorage.setItem(LEAD_KEY, String(minutes));
  await askAndRegister(minutes > 0);
}

export async function setTopic(topic: Topic, on: boolean) {
  const others = readTopics().filter((other) => other !== topic);
  localStorage.setItem(TOPICS_KEY, (on ? [...others, topic] : others).join());
  notify();
  await askAndRegister(on);
}

/** Signing in again, or a new server key, needs the browser to register again. The page shell does it once. */
export function useAlertRegistration() {
  useEffect(() => {
    if (readLead() || readTopics().length) void register();
  }, []);
}

const NOTES: Record<AlertState, string> = {
  off: "",
  saving: "Setting up alerts…",
  push: "Alerts arrive even when Mistlog is closed, as long as your browser is running.",
  tab: "This browser only shows alerts while Mistlog is open in a tab.",
  blocked: "Your browser blocks notifications from this site, so alerts only show on this page.",
  failed: "Couldn't set up alerts for when Mistlog is closed. They still work while it's open in a tab.",
};
/** Trades and prices are checked by the server, so there's no open tab to fall back on. */
const TOPIC_NOTES: Record<AlertState, string> = {
  ...NOTES,
  tab: "This browser can't get these alerts.",
  blocked: "Your browser blocks notifications from this site. Allow them in its settings to get these alerts.",
  failed: "Couldn't set up alerts. Try again in a minute.",
};

function AlertNote({ notes }: { notes: Record<AlertState, string> }) {
  const current = useSyncExternalStore(subscribe, () => state);
  const [test, setTest] = useState("");
  const sendTest = () =>
    testPush().then(
      () => setTest("Sent. It should appear in a few seconds."),
      (err: Error) => setTest(err.message),
    );
  return (
    <small role="status">
      {test || notes[current]}
      {current === "push" && !test && (
        <>
          {" "}
          <button className="link" onClick={() => void sendTest()}>
            Send a test
          </button>
        </>
      )}
    </small>
  );
}

export function ReminderSetting() {
  const [lead, choose] = useState(readLead);
  const change = (minutes: number) => {
    choose(minutes);
    void setLead(minutes);
  };
  return (
    <div className="reminder">
      <label>
        Alert me about starred events{" "}
        <select value={lead} onChange={(e) => change(Number(e.target.value))}>
          <option value={0}>Never</option>
          {[5, 10, 15].map((minutes) => (
            <option key={minutes} value={minutes}>
              {minutes} minutes before
            </option>
          ))}
        </select>
      </label>
      {lead > 0 && <AlertNote notes={NOTES} />}
    </div>
  );
}

/** Turns one kind of alert on or off in this browser. */
export function AlertToggle({ topic, children }: { topic: Topic; children: ReactNode }) {
  // Watching a price turns its alerts on too, so follow the saved choice instead of keeping a copy.
  const on = useSyncExternalStore(subscribe, () => readTopics().includes(topic));
  return (
    <div className="reminder">
      <label className="check">
        <input type="checkbox" checked={on} onChange={(e) => void setTopic(topic, e.target.checked)} /> {children}
      </label>
      {on && <AlertNote notes={TOPIC_NOTES} />}
    </div>
  );
}
