import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { clock, date } from "@shared/format";
import { AccountIcon, BellIcon, EventsIcon, TodayIcon, TradeIcon } from "@/components/icons";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Loaded, Muted, Notice, Pills, Switch } from "@/components/ui";
import { queryClient } from "@/lib/api";
import { markRead, useSentAlerts, type SentAlert } from "@/lib/alerts";
import { toast } from "@/lib/overlay";
import { usePrefs, type Prefs, type Topic } from "@/lib/prefs";
import {
  changeAlerts,
  openPhoneSettings,
  screenFor,
  sendTest,
  setTopic,
  startWithEverything,
  turnOffAlerts,
  useAlertState,
} from "@/lib/push";
import { colors } from "@/lib/theme";

export default function Alerts() {
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [view, setView] = useState<"recent" | "choices">(show === "choices" ? "choices" : "recent");
  return (
    <Screen title="Alerts" refresh={() => queryClient.invalidateQueries({ queryKey: ["alerts"] })}>
      <Card tight>
        <Pills
          even
          label="Show"
          value={view}
          onChange={setView}
          options={[
            ["recent", "Recent"],
            ["choices", "What to send"],
          ]}
        />
      </Card>
      {view === "recent" ? <Recent /> : <Choices />}
    </Screen>
  );
}

const ICONS: Partial<Record<SentAlert["topic"], typeof BellIcon>> = {
  events: EventsIcon,
  trades: TradeIcon,
  prices: TradeIcon,
  daily: TodayIcon,
  weekly: TodayIcon,
  birthdays: AccountIcon,
};

function dayOf(time: string) {
  const day = new Date(time).toDateString();
  if (day === new Date().toDateString()) return "Today";
  return day === new Date(Date.now() - 86_400_000).toDateString() ? "Yesterday" : date(time);
}

function Recent() {
  const query = useSentAlerts();
  const unread = Boolean(query.data?.unread);
  // Leaving the list counts as having read it, so the dots stay while you look.
  useEffect(() => {
    if (!unread) return;
    return () => void markRead().catch(() => {});
  }, [unread]);
  return (
    <Loaded query={query}>
      {({ alerts }) => {
        const days = [...new Set(alerts.map((alert) => dayOf(alert.sentAt)))];
        if (!days.length)
          return (
            <Card>
              <Muted>No alerts yet. What Mistlog sends to your phone shows up here too.</Muted>
            </Card>
          );
        return days.map((day) => {
          const list = alerts.filter((alert) => dayOf(alert.sentAt) === day);
          return (
            <Card key={day} title={day}>
              <View>
                {list.map((alert, i) => (
                  <AlertRow key={alert.id} alert={alert} last={i === list.length - 1} />
                ))}
              </View>
            </Card>
          );
        });
      }}
    </Loaded>
  );
}

function AlertRow({ alert, last }: { alert: SentAlert; last: boolean }) {
  const Icon = ICONS[alert.topic] ?? BellIcon;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate(screenFor(alert.url))}
      style={({ pressed }) => [styles.row, last && { borderBottomWidth: 0 }, pressed && { opacity: 0.55 }]}
    >
      <View style={styles.icon}>
        <Icon size={22} color={colors.red} />
      </View>
      <View style={{ flex: 1 }}>
        <Text kind="strong">{alert.title}</Text>
        <Text kind="small">{alert.body}</Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 6 }}>
        <Text kind="small">{clock(Date.parse(alert.sentAt))}</Text>
        {!alert.readAt && <View style={styles.dot} accessibilityLabel="New" />}
      </View>
    </Pressable>
  );
}

const TOPICS: [Topic, label: string, note: string][] = [
  ["trades", "Trading Post sales and orders", "When something you listed sells or an order is filled"],
  ["prices", "Prices you're watching", "When an item reaches your price"],
  ["daily", "Daily reset", "An hour before, if you have Wizard's Vault objectives left"],
  ["weekly", "Weekly reset", "Eight hours before, if you have weekly objectives left"],
  ["birthdays", "Character birthdays", "On the day the gift arrives"],
  ["news", "News about Mistlog", "Such as when it's down for maintenance"],
];

function Choices() {
  const { alerts, lead, topics } = usePrefs();
  const state = useAlertState();
  return (
    <>
      <Card title="Alerts on this phone">
        <Switch on={Boolean(alerts)} onChange={(on) => void (on ? startWithEverything() : turnOffAlerts())}>
          Send alerts to this phone
        </Switch>
        {alerts && state === "blocked" && (
          <>
            <Notice>Notifications for Mistlog are turned off in your phone's settings.</Notice>
            <Button onPress={() => void openPhoneSettings()}>Open settings</Button>
          </>
        )}
        {alerts && state === "failed" && (
          <Notice tone="error">
            Couldn't set up alerts. Check your connection, then switch them off and on again.
          </Notice>
        )}
        {alerts && state === "unavailable" && <Notice>Alerts only work on a real phone, not in a simulator.</Notice>}
        {alerts && state === "on" && (
          <Button
            onPress={() =>
              void sendTest().then(
                () => toast("Sent. It should appear in a few seconds."),
                (err: Error) => toast(err.message),
              )
            }
          >
            Send a test
          </Button>
        )}
      </Card>
      {alerts && (
        <>
          <Card title="Starred events">
            <Text>Tell me this long before one starts</Text>
            <Pills<Prefs["lead"]>
              even
              label="Time before an event"
              value={lead}
              onChange={(minutes) => void changeAlerts({ lead: minutes })}
              options={[
                [0, "Never"],
                [5, "5 min"],
                [10, "10 min"],
                [15, "15 min"],
              ]}
            />
          </Card>
          <Card title="Other alerts">
            {TOPICS.map(([topic, label, note]) => (
              <Switch key={topic} on={topics.includes(topic)} onChange={(on) => void setTopic(topic, on)} note={note}>
                {label}
              </Switch>
            ))}
          </Card>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 11,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.well,
  },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.stroke },
});
