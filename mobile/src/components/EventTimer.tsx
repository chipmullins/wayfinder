import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { clock, countdown } from "@shared/format";
import { comingUp, happeningNow, occurrences, type Occurrence } from "@shared/timer";
import type { Dailies, EventSchedule, GameEvent } from "@shared/types";
import { useEvents, useMe, useOptionalPlayerData } from "@/lib/api";
import { colors, releaseColors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { EventRow, useOpenEvent } from "./events";
import { Text } from "./Text";
import { Card, CheckBox, Link, Loaded, Muted, Pills, SearchInput, Select } from "./ui";

const HOUR = 3_600_000;
const QUARTER = HOUR / 4;
const ALL = "All events";
const TRACKED = "Starred";
type IsDone = (event: GameEvent) => boolean;

/** Which events the API says are already done today. Empty when signed out. */
function useDone(): Set<string> {
  const { data } = useOptionalPlayerData<Dailies>("/dailies");
  return useMemo(
    () => new Set([...(data?.worldBosses ?? []), ...(data?.mapChests ?? [])].filter((c) => c.done).map((c) => c.id)),
    [data],
  );
}

export function EventTimer() {
  const schedule = useEvents();
  return <Loaded query={schedule}>{(data) => <Timer schedule={data} />}</Loaded>;
}

function Timer({ schedule }: { schedule: EventSchedule }) {
  const signedIn = Boolean(useMe().data?.user);
  const finished = useDone();
  const [group, setGroup] = useState(ALL);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"timeline" | "list">("timeline");
  const [hideDone, setHideDone] = useState(false);

  const isDone: IsDone = (event) => finished.has(event.worldBoss ?? "") || finished.has(event.mapChest ?? "");
  const groups = [ALL, ...(signedIn ? [TRACKED] : []), ...new Set(schedule.events.map((event) => event.group))];
  const needle = query.trim().toLowerCase();
  const events = schedule.events.filter(
    (event) =>
      (group === ALL || (group === TRACKED ? schedule.tracked.includes(event.id) : event.group === group)) &&
      (!hideDone || !isDone(event)) &&
      `${event.name} ${event.map}`.toLowerCase().includes(needle),
  );
  return (
    <>
      <Card>
        <Pills
          even
          label="View"
          value={view}
          onChange={setView}
          options={[
            ["timeline", "Timeline"],
            ["list", "List"],
          ]}
        />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Select
            label="Show"
            value={group}
            onChange={setGroup}
            options={groups.map((name) => [name, name])}
            style={{ flex: 1 }}
          />
          <SearchInput label="Event or map" value={query} onChangeText={setQuery} style={{ flex: 1 }} />
        </View>
        {signedIn && (
          <View style={styles.extras}>
            {finished.size > 0 ? (
              <CheckBox on={hideDone} onChange={setHideDone}>
                Hide done today
              </CheckBox>
            ) : (
              <View />
            )}
            <Link onPress={() => router.push({ pathname: "/alerts", params: { show: "choices" } })}>Event alerts</Link>
          </View>
        )}
      </Card>
      {!events.length ? (
        <Card>
          <Muted>
            {group === TRACKED && !needle
              ? "You haven't starred any events. Star one to add it here."
              : "No events match."}
          </Muted>
        </Card>
      ) : view === "timeline" ? (
        <Timeline events={events} isDone={isDone} />
      ) : (
        <EventLists events={events} isDone={isDone} />
      )}
    </>
  );
}

function EventLists({ events, isDone }: { events: GameEvent[]; isDone: IsDone }) {
  const now = useNow(15_000);
  const rows = (runs: Occurrence[]) =>
    runs.length ? (
      <View>
        {runs.map((run, i) => (
          <EventRow
            key={`${run.event.id}-${run.start}`}
            run={run}
            done={isDone(run.event)}
            last={i === runs.length - 1}
          />
        ))}
      </View>
    ) : (
      <Muted>Nothing right now.</Muted>
    );
  return (
    <>
      <Card title="Happening now">{rows(happeningNow(events, now))}</Card>
      <Card title="In the next 2 hours">{rows(comingUp(events, now, 2 * HOUR))}</Card>
    </>
  );
}

const HOUR_WIDTH = 420;
const SPAN = 3.5 * HOUR;
const TOP = 30;

function Timeline({ events, isDone }: { events: GameEvent[]; isDone: IsDone }) {
  const now = useNow(15_000);
  const open = useOpenEvent();
  // Moves on a quarter of an hour at a time, so nothing shifts while you're looking.
  const from = Math.floor(now / QUARTER - 1) * QUARTER;
  const at = (time: number) => ((time - from) / HOUR) * HOUR_WIDTH;
  const width = at(from + SPAN);
  const ticks = Array.from({ length: SPAN / QUARTER - 1 }, (_, i) => from + (i + 1) * QUARTER);

  const groups = useMemo(() => {
    const byGroup = new Map<string, GameEvent[]>();
    for (const event of events) byGroup.set(event.group, [...(byGroup.get(event.group) ?? []), event]);
    return [...byGroup]
      .map(([name, members]) => ({ name, lanes: pack(occurrences(members, from, from + SPAN)) }))
      .filter(({ lanes }) => lanes.length);
  }, [events, from]);

  const scrolled = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrolled.set(Math.max(0, e.contentOffset.x));
  });
  const stay = useAnimatedStyle(() => ({ transform: [{ translateX: scrolled.get() }] }));

  return (
    <Card tight>
      <Animated.ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <View style={{ width }}>
          <View style={{ height: TOP }} />
          {ticks.map((time) => (
            <View key={time} style={[styles.tick, { left: at(time) }]} pointerEvents="none">
              {/* Leaves room for the current time, which has its own label. */}
              {Math.abs(at(time) - at(now)) > 62 && (
                <Text kind="small" style={{ marginLeft: 5 }} maxFontSizeMultiplier={1.1}>
                  {clock(time)}
                </Text>
              )}
            </View>
          ))}
          <View style={{ gap: 7 }}>
            {groups.map(({ name, lanes }) => {
              const { wash, wash2, ink, strong } = releaseColors(name);
              return (
                <View key={name} style={[styles.group, { backgroundColor: `rgba(${wash},0.17)` }]}>
                  <Animated.View style={[stay, { alignSelf: "flex-start" }]}>
                    <Text kind="heading" accessibilityRole="header" color={ink} style={{ fontSize: 17, marginLeft: 7 }}>
                      {name}
                    </Text>
                  </Animated.View>
                  {lanes.map((lane, i) => (
                    <View key={i} style={{ height: 42 }}>
                      {lane.map((run) => {
                        const left = Math.max(0, at(run.start));
                        const active = run.start <= now && run.end > now;
                        const past = run.end <= now;
                        const done = isDone(run.event);
                        const when = active
                          ? `${countdown(run.end - now)} left`
                          : past
                            ? "ended"
                            : `in ${countdown(run.start - now)}`;
                        return (
                          <Pressable
                            key={`${run.event.id}-${run.start}`}
                            accessibilityRole="button"
                            accessibilityLabel={`${run.event.name}, ${run.event.map}, ${when}${done ? ", done today" : ""}`}
                            onPress={() => open(run.event)}
                            style={[
                              styles.run,
                              {
                                left: left + 1,
                                width: Math.min(width, at(run.end)) - left - 3,
                                backgroundImage: active
                                  ? `linear-gradient(100deg, ${ink}, ${strong})`
                                  : `linear-gradient(100deg, rgba(${wash},0.5), rgba(${wash2},0.42))`,
                                borderColor: active ? ink : `rgba(${wash2},0.5)`,
                              },
                              (past || (done && !active)) && { opacity: 0.5 },
                            ]}
                          >
                            <Text
                              kind="label"
                              numberOfLines={1}
                              maxFontSizeMultiplier={1.15}
                              color={active ? "#fff" : ink}
                              style={done && { textDecorationLine: "line-through" }}
                            >
                              {run.event.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
          <View style={[styles.now, { left: at(now) }]} pointerEvents="none" accessibilityElementsHidden>
            <View style={styles.nowLabel}>
              <Text
                kind="label"
                color={colors.card}
                numberOfLines={1}
                maxFontSizeMultiplier={1}
                style={{ fontSize: 13 }}
              >
                {clock(now)}
              </Text>
            </View>
          </View>
        </View>
      </Animated.ScrollView>
    </Card>
  );
}

function pack(runs: Occurrence[]): Occurrence[][] {
  const lanes: Occurrence[][] = [];
  for (const run of runs) {
    const free = lanes.find((lane) => lane[lane.length - 1]!.end <= run.start);
    if (free) free.push(run);
    else lanes.push([run]);
  }
  return lanes;
}

const styles = StyleSheet.create({
  extras: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 },
  tick: { position: "absolute", top: 4, bottom: 0, borderLeftWidth: 1, borderLeftColor: "rgba(120,80,40,0.2)" },
  group: { borderRadius: 8, paddingTop: 4, paddingBottom: 3 },
  run: {
    position: "absolute",
    top: 1,
    height: 38,
    borderWidth: 1,
    borderRadius: 9,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  now: { position: "absolute", top: 0, bottom: 0, width: 3, marginLeft: -1.5, backgroundColor: colors.dark },
  nowLabel: {
    position: "absolute",
    top: 1,
    left: -34,
    width: 71,
    alignItems: "center",
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: colors.dark,
  },
});
