import { router } from "expo-router";
import { useContext } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { clock, countdown } from "@shared/format";
import { occurrences, type Occurrence } from "@shared/timer";
import type { GameEvent } from "@shared/types";
import { SelectedAccount, trackEvent, useEvents, useMe } from "@/lib/api";
import { closeSheet, showSheet, toast } from "@/lib/overlay";
import { copyWaypoint } from "@/lib/push";
import { colors, releaseColors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { Text } from "./Text";
import { Button, StarButton, openWiki } from "./ui";

const HOUR = 3_600_000;

/** Whole minutes while there's time, and seconds when it gets close. */
const rough = (ms: number) => {
  const minutes = Math.ceil(ms / 60_000);
  if (ms < 90_000) return countdown(ms);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

export function TrackEvent({ event }: { event: GameEvent }) {
  const signedIn = Boolean(useMe().data?.user);
  const on = useEvents().data?.tracked.includes(event.id) ?? false;
  if (!signedIn) return null;
  return (
    <StarButton
      on={on}
      name={event.name}
      onToggle={() => void trackEvent(event.id, !on).catch((err: Error) => toast(err.message))}
    />
  );
}

export function EventRow({ run, done, last }: { run: Occurrence; done?: boolean; last?: boolean }) {
  const now = useNow();
  const open = useOpenEvent();
  const { event, start, end } = run;
  const active = start <= now;
  const { wash, strong } = releaseColors(event.group);
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <View
        style={[styles.stripe, { backgroundImage: `linear-gradient(rgb(${wash}), ${strong})` }]}
        pointerEvents="none"
      />
      <Pressable
        accessibilityRole="button"
        onPress={() => open(event)}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.55 }]}
      >
        <View style={{ width: 66 }}>
          <Text kind="strong" color={active ? strong : colors.dark} style={{ fontSize: 17 }} numberOfLines={1}>
            {rough((active ? end : start) - now)}
          </Text>
          <Text kind="small">{active ? "left" : clock(start)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            kind="strong"
            color={done ? colors.soft : colors.ink}
            style={done && { textDecorationLine: "line-through" }}
          >
            {event.name}
          </Text>
          <Text kind="small">
            {event.map}
            {done && ". Done today"}
          </Text>
        </View>
      </Pressable>
      <TrackEvent event={event} />
    </View>
  );
}

export function useOpenEvent() {
  const guest = !useContext(SelectedAccount);
  return (event: GameEvent) => showSheet(event.name, <EventSheet event={event} guest={guest} />);
}

function EventSheet({ event, guest }: { event: GameEvent; guest: boolean }) {
  const now = useNow();
  const runs = occurrences([event], now, now + 24 * HOUR);
  const running = runs.find((run) => run.start <= now);
  const upcoming = runs.filter((run) => run.start > now);
  const next = upcoming[0];
  const params = { event: event.id };
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", paddingRight: 40 }}>
        <View style={{ flex: 1 }}>
          <Text kind="heading" color={releaseColors(event.group).strong}>
            {event.name}
          </Text>
          <Text kind="small">
            {event.map}. {event.group}
          </Text>
        </View>
        <TrackEvent event={event} />
      </View>
      {running && <Text kind="strong">Happening now, {countdown(running.end - now)} left</Text>}
      {next && (
        <Text>
          Next start in {countdown(next.start - now)}, at {clock(next.start)}
        </Text>
      )}
      {upcoming.length > 1 && (
        <Text kind="small">
          Then at{" "}
          {upcoming
            .slice(1)
            .map((run) => clock(run.start))
            .join(", ")}
        </Text>
      )}
      {event.waypoint && (
        <>
          <Button tone="primary" onPress={() => void copyWaypoint(event.waypoint!)}>
            Copy waypoint
          </Button>
          <Button
            onPress={() => {
              closeSheet();
              router.navigate(guest ? { pathname: "/guest/map", params } : { pathname: "/map", params });
            }}
          >
            Show on map
          </Button>
        </>
      )}
      <Button onPress={() => openWiki(event.wiki)}>Open on the wiki</Button>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.line },
  stripe: { position: "absolute", left: 0, top: 9, bottom: 9, width: 4, borderRadius: 3 },
  main: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 60,
    paddingVertical: 7,
    paddingLeft: 11,
  },
});
