import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { clock, countdown } from "@shared/format";
import { KINDS, boxAround, search, type Found } from "@shared/map";
import { nextStart, occurrences, type Occurrence } from "@shared/timer";
import type { EventSchedule, GameEvent, MapPlace, PlaceKind, Point, WorldMapData, ZoneMap } from "@shared/types";
import { api, asset, useEvents } from "@/lib/api";
import { levelRange } from "@/lib/mapNames";
import { closeSheet, showSheet, toast } from "@/lib/overlay";
import { copyWaypoint } from "@/lib/push";
import { colors, releaseColors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { TrackEvent } from "../events";
import { CloseIcon, LayersIcon } from "../icons";
import { Text } from "../Text";
import { Button, Card, Loaded, Muted, Row, SearchInput, Switch, WikiLink } from "../ui";
import { WorldMap, type MapHandle, type Pin } from "./WorldMap";

const SOON = 30 * 60_000;
/** The part most people know, which is what the map opens on. */
const MAINLAND = ["Kryta", "Ascalon", "Shiverpeak Mountains", "Tarnished Coast", "Ruins of Orr", "Heart of Maguuma"];
const FIRST_SHOWN: PlaceKind[] = ["waypoint", "dungeon", "raid", "landmark", "vista", "heart", "hero"];

type Chosen = { event: GameEvent; at: Point } | { map: ZoneMap; place?: MapPlace };

export function MapExplorer() {
  const world = useQuery({
    queryKey: ["map"],
    queryFn: () => api<WorldMapData>("/map"),
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const events = useEvents();
  if (world.data) return <Explorer data={world.data} schedule={events.data} />;
  return (
    <View style={{ padding: 14 }}>
      <Loaded query={world}>{() => null}</Loaded>
    </View>
  );
}

function Explorer({ data, schedule }: { data: WorldMapData; schedule: EventSchedule | undefined }) {
  const map = useRef<MapHandle>(null);
  const { event: wanted } = useLocalSearchParams<{ event?: string }>();
  const [shown, setShown] = useState(() => new Set(FIRST_SHOWN));
  const [showEvents, setShowEvents] = useState(true);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const now = useNow(5000);

  const start = useMemo(() => {
    const mainland = data.maps.filter((zone) => MAINLAND.includes(zone.region));
    return boxAround(mainland.length ? mainland : data.maps);
  }, [data.maps]);
  const waypoints = useMemo(() => {
    const links = new Map<string, Point>();
    for (const zone of data.maps)
      for (const place of zone.places) if (place.kind === "waypoint" && place.link) links.set(place.link, place.at);
    return links;
  }, [data.maps]);

  const spotOf = (event: GameEvent) => waypoints.get(event.waypoint ?? "");
  const openEvent = (event: GameEvent, at: Point) => {
    setChosen({ event, at });
    map.current?.goTo(at);
  };

  const wantedEvent = schedule?.events.find((event) => event.id === wanted);
  useEffect(() => {
    const at = wantedEvent && spotOf(wantedEvent);
    if (!at) return;
    setChosen({ event: wantedEvent, at });
    // The map may still be measuring itself.
    const timer = setTimeout(() => map.current?.goTo(at), 60);
    return () => clearTimeout(timer);
  }, [wantedEvent?.id]);

  const pick = ({ map: zone, place }: Found) => {
    setChosen({ map: zone, place });
    if (place) setShown((old) => new Set(old).add(place.kind));
    map.current?.goTo(place ? place.at : boxAround([zone]));
  };
  const openLayers = () =>
    showSheet(
      "Show on the map",
      <Layers
        data={data}
        first={{ shown, showEvents }}
        onShown={setShown}
        onEvents={setShowEvents}
        onGoTo={(zones) => {
          closeSheet();
          map.current?.goTo(zones ? boxAround(zones) : start);
        }}
      />,
    );

  const pins = showEvents ? eventPins(schedule?.events ?? [], now, spotOf, openEvent) : [];
  const selected = !chosen ? null : "event" in chosen ? chosen.at : (chosen.place?.at ?? null);
  return (
    <View style={{ flex: 1 }}>
      <WorldMap
        ref={map}
        data={data}
        start={start}
        shown={shown}
        pins={pins}
        selected={selected}
        onSelect={(found) => {
          Keyboard.dismiss();
          setChosen(found);
        }}
        buttons={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choose what to show"
            onPress={openLayers}
            style={({ pressed }) => [styles.layers, pressed && { opacity: 0.6 }]}
          >
            <LayersIcon />
          </Pressable>
        }
      />
      <MapSearch maps={data.maps} onPick={pick} />
      {chosen && <ChosenCard chosen={chosen} onClose={() => setChosen(null)} />}
    </View>
  );
}

/** One pin per spot. When several events share a waypoint, the first one to start gets it. */
function eventPins(
  events: GameEvent[],
  now: number,
  spotOf: (event: GameEvent) => Point | undefined,
  open: (event: GameEvent, at: Point) => void,
): Pin[] {
  const spots = new Map<string, { at: Point; run: Occurrence }>();
  for (const run of occurrences(events, now, now + SOON)) {
    const at = spotOf(run.event);
    if (at && !spots.has(at.join())) spots.set(at.join(), { at, run });
  }
  return [...spots].map(([key, { at, run }]) => {
    const { event, start, end } = run;
    const active = start <= now;
    const when = active ? `${countdown(end - now)} left` : `in ${countdown(start - now)}`;
    const { strong } = releaseColors(event.group);
    return {
      key,
      at,
      label: `${event.name}, ${event.map}, ${when}`,
      onPress: () => open(event, at),
      content: (
        <>
          <View style={[styles.pin, { borderColor: strong }, active && { backgroundColor: strong }]}>
            <Text kind="label" maxFontSizeMultiplier={1} numberOfLines={1} color={active ? colors.card : strong}>
              {active ? "Now" : `${Math.ceil((start - now) / 60_000)} min`}
            </Text>
          </View>
          <View style={[styles.point, { borderTopColor: strong }]} />
        </>
      ),
    };
  });
}

function MapSearch({ maps, onPick }: { maps: ZoneMap[]; onPick(found: Found): void }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => search(maps, query), [maps, query]);
  const pick = (found: Found) => {
    setQuery("");
    Keyboard.dismiss();
    onPick(found);
  };
  return (
    <View style={styles.search} pointerEvents="box-none">
      <Card tight>
        <SearchInput
          label="Find a map or place"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => results[0] && pick(results[0])}
        />
        {query.trim().length > 1 &&
          (results.length ? (
            <ScrollView style={{ maxHeight: 250 }} keyboardShouldPersistTaps="handled">
              <View style={{ paddingHorizontal: 8 }}>
                {results.map((found, i) => (
                  <Row key={found.key} last={i === results.length - 1} onPress={() => pick(found)}>
                    <Text kind="strong">{found.label}</Text>
                    <Text kind="small">{found.detail}</Text>
                  </Row>
                ))}
              </View>
            </ScrollView>
          ) : (
            <Muted>Nothing by that name.</Muted>
          ))}
      </Card>
    </View>
  );
}

/** Sheets keep the first choices they were given, so this keeps its own copy and passes changes on. */
function Layers({
  data,
  first,
  onShown,
  onEvents,
  onGoTo,
}: {
  data: WorldMapData;
  first: { shown: Set<PlaceKind>; showEvents: boolean };
  onShown(shown: Set<PlaceKind>): void;
  onEvents(on: boolean): void;
  onGoTo(maps: ZoneMap[] | null): void;
}) {
  const [shown, setShown] = useState(first.shown);
  const [events, setEvents] = useState(first.showEvents);
  const toggle = (kind: PlaceKind, on: boolean) => {
    const next = new Set(shown);
    if (on) next.add(kind);
    else next.delete(kind);
    setShown(next);
    onShown(next);
  };
  const regions = [...new Set(data.maps.map((zone) => zone.region))].sort();
  return (
    <>
      <Text kind="heading">Show on the map</Text>
      <View>
        <Switch
          on={events}
          onChange={(on) => {
            setEvents(on);
            onEvents(on);
          }}
        >
          Events in the next half hour
        </Switch>
        {KINDS.map(({ kind, label }) => (
          <View key={kind} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {data.icons[kind] ? (
              <Image source={asset(data.icons[kind])} style={{ width: 24, height: 24 }} />
            ) : (
              <View style={{ width: 24 }} />
            )}
            <View style={{ flex: 1 }}>
              <Switch on={shown.has(kind)} onChange={(on) => toggle(kind, on)}>
                {label}
              </Switch>
            </View>
          </View>
        ))}
      </View>
      <Muted>Zoom in to see more places.</Muted>
      <Text kind="heading">Go to</Text>
      <View>
        <Row onPress={() => onGoTo(null)}>Central Tyria</Row>
        <Row onPress={() => onGoTo(data.maps)}>The whole world</Row>
        {regions.map((name, i) => (
          <Row
            key={name}
            last={i === regions.length - 1}
            onPress={() => onGoTo(data.maps.filter((zone) => zone.region === name))}
          >
            {name}
          </Row>
        ))}
      </View>
    </>
  );
}

function ChosenCard({ chosen, onClose }: { chosen: Chosen; onClose(): void }) {
  return (
    <View style={styles.chosen}>
      <Card style={{ paddingRight: 48 }}>
        {"event" in chosen ? <ChosenEvent event={chosen.event} /> : <ChosenPlace {...chosen} />}
      </Card>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={styles.close}>
        <CloseIcon />
      </Pressable>
    </View>
  );
}

function ChosenEvent({ event }: { event: GameEvent }) {
  const now = useNow();
  const running = occurrences([event], now, now + 1)[0];
  const next = nextStart(event, now);
  return (
    <>
      <View>
        <Text kind="heading" color={releaseColors(event.group).strong}>
          {event.name}
        </Text>
        <Text kind="small">{event.map}</Text>
        {running && <Text kind="strong">Happening now, {countdown(running.end - now)} left</Text>}
        <Text>
          Next start in {countdown(next - now)}, at {clock(next)}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button tone="primary" onPress={() => void copyWaypoint(event.waypoint!)}>
          Copy waypoint
        </Button>
        <TrackEvent event={event} />
        <WikiLink title={event.wiki} />
      </View>
    </>
  );
}

function ChosenPlace({ map, place }: { map: ZoneMap; place?: MapPlace }) {
  const levels = levelRange(map);
  // Vistas and the like have no page of their own, so those link to the map's page.
  const named = place && ["waypoint", "landmark", "dungeon"].includes(place.kind);
  const copy = async (link: string) => {
    await Clipboard.setStringAsync(link);
    toast("Copied. Paste it in game chat.");
  };
  return (
    <>
      <View>
        <Text kind="heading">{place?.name ?? map.name}</Text>
        <Text kind="small">
          {place ? `${KINDS.find((k) => k.kind === place.kind)!.one} in ${map.name}` : map.region}
          {levels && `. ${levels}`}
        </Text>
      </View>
      <View style={styles.actions}>
        {place?.link && (
          <Button tone="primary" onPress={() => void copy(place.link!)}>
            Copy chat link
          </Button>
        )}
        <WikiLink title={named ? place.name : map.name} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  search: { position: "absolute", top: 12, left: 14, right: 14 },
  layers: {
    width: 46,
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.edge,
    borderRadius: 8,
    backgroundColor: colors.card,
  },
  pin: { paddingHorizontal: 9, paddingVertical: 4, borderWidth: 2, borderRadius: 9, backgroundColor: colors.card },
  point: {
    width: 0,
    height: 0,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 9,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
  },
  chosen: { position: "absolute", left: 14, right: 14, bottom: 22 },
  close: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 14 },
});
