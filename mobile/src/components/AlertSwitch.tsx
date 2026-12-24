import { usePrefs, type Topic } from "@/lib/prefs";
import { openPhoneSettings, setTopic, useAlertState } from "@/lib/push";
import { Button, Notice, Switch } from "./ui";

/** Turns one kind of alert on or off for this phone. */
export function AlertSwitch({ topic, note, children }: { topic: Topic; note?: string; children: string }) {
  const { alerts, topics } = usePrefs();
  const state = useAlertState();
  const on = Boolean(alerts) && topics.includes(topic);
  return (
    <>
      <Switch on={on} onChange={(next) => void setTopic(topic, next)} note={note}>
        {children}
      </Switch>
      {on && state === "blocked" && (
        <>
          <Notice>Notifications for Mistlog are turned off in your phone's settings.</Notice>
          <Button onPress={() => void openPhoneSettings()}>Open settings</Button>
        </>
      )}
    </>
  );
}
