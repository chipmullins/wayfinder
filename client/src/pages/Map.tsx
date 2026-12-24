import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CopyLink, CopyWaypoint, TrackEvent } from "../components/events";
import { hoverCard } from "../components/HoverCard";
import { Loaded, PageTitle, WikiLink, useNow } from "../components/ui";
import { WorldMap, type MapHandle, type Pin } from "../components/WorldMap";
import { api, useEvents } from "../lib/api";
import { clock, countdown } from "../lib/format";
import { KINDS, boxAround, search, type Found } from "../lib/map";
import { levelRange } from "../lib/paint";
import { releaseClass } from "../lib/release";
import { nextStart, occurrences, type Occurrence } from "../lib/timer";
import type { EventSchedule, GameEvent, MapPlace, PlaceKind, Point, WorldMapData, ZoneMap } from "../lib/types";

const SOON = 30 * 60_000;
/** The part most people know, which is what the map opens on. */
const MAINLAND = ["Kryta", "Ascalon", "Shiverpeak Mountains", "Tarnished Coast", "Ruins of Orr", "Heart of Maguuma"];
const FIRST_SHOWN: PlaceKind[] = ["waypoint", "dungeon", "raid", "landmark", "vista", "heart", "hero"];

type Chosen = { event: GameEvent; at: Point } | { map: ZoneMap; place?: MapPlace };

export function MapPage() {
  const world = useQuery({
    queryKey: ["map"],
    queryFn: () => api<WorldMapData>("/map"),
    staleTime: Infinity,
  });
  const events = useEvents();
  return (
    <>
      <PageTitle note="Drag to move, scroll or pinch to zoom. Click a marker for its chat link.">World map</PageTitle>
      <Loaded query={world}>{(data) => <Explorer data={data} schedule={events.data} />}</Loaded>
    </>
  );
}

function Explorer({ data, schedule }: { data: WorldMapData; schedule: EventSchedule | undefined }) {
  const map = useRef<MapHandle>(null);
  const [params] = useSearchParams();
  const [shown, setShown] = useState(() => new Set(FIRST_SHOWN));
  const [showEvents, setShowEvents] = useState(true);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const now = useNow();

  const regions = useMemo(() => Map.groupBy(data.maps, (zone) => zone.region), [data.maps]);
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

  const wanted = params.get("event");
  const wantedEvent = schedule?.events.find((event) => event.id === wanted);
  useEffect(() => {
    const at = wantedEvent && spotOf(wantedEvent);
    if (at) openEvent(wantedEvent, at);
  }, [wantedEvent?.id]);

  const pins: Pin[] = showEvents ? eventPins(schedule?.events ?? [], now, spotOf, openEvent) : [];
  const toggle = (kind: PlaceKind) =>
    setShown((old) => {
      const next = new Set(old);
      if (!next.delete(kind)) next.add(kind);
      return next;
    });
  const pick = ({ map: zone, place }: Found) => {
    setChosen({ map: zone, place });
    if (place) setShown((old) => new Set(old).add(place.kind));
    map.current?.goTo(place ? place.at : boxAround([zone]));
  };

  const selected = !chosen ? null : "event" in chosen ? chosen.at : (chosen.place?.at ?? null);
  return (
    <>
      <div className="event-tools map-tools">
        <MapSearch maps={data.maps} onPick={pick} />
        <label>
          Go to{" "}
          <select
            value=""
            onChange={(e) => {
              const zones = regions.get(e.target.value);
              map.current?.goTo(zones ? boxAround(zones) : e.target.value === "all" ? boxAround(data.maps) : start);
            }}
          >
            <option value="" disabled>
              Pick a region
            </option>
            <option value="mainland">Central Tyria</option>
            <option value="all">The whole world</option>
            {[...regions.keys()].sort().map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Show</legend>
          <label className="check">
            <input type="checkbox" checked={showEvents} onChange={(e) => setShowEvents(e.target.checked)} /> Events
          </label>
          {KINDS.map(({ kind, label }) => (
            <label className="check" key={kind}>
              <input type="checkbox" checked={shown.has(kind)} onChange={() => toggle(kind)} />
              {data.icons[kind] && <img src={data.icons[kind]} alt="" width={20} height={20} />}
              {label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="card map-card">
        <WorldMap
          ref={map}
          data={data}
          start={start}
          shown={shown}
          pins={pins}
          selected={selected}
          onSelect={setChosen}
        >
          {chosen && <ChosenCard chosen={chosen} now={now} onClose={() => setChosen(null)} />}
        </WorldMap>
        {showEvents && (
          <p className="muted">Events show up here half an hour before they start. Zoom in to see more places.</p>
        )}
      </div>
    </>
  );
}

/** One pin per spot. When several events share a waypoint, the first one to start gets it. */
function eventPins(
  events: GameEvent[],
  now: number,
  spotOf: (event: GameEvent) => Point | undefined,
  open: (event: GameEvent, at: Point) => void,
): Pin[] {
  const spots = new Map<string, { at: Point; runs: Occurrence[] }>();
  for (const run of occurrences(events, now, now + SOON)) {
    const at = spotOf(run.event);
    if (!at) continue;
    const key = at.join();
    if (!spots.has(key)) spots.set(key, { at, runs: [] });
    spots.get(key)!.runs.push(run);
  }
  return [...spots].map(([key, { at, runs }]) => {
    const { event, start, end } = runs[0]!;
    const active = start <= now;
    const when = active ? `${countdown(end - now)} left` : `in ${countdown(start - now)}`;
    return {
      key,
      at,
      content: (
        <button
          className={`map-event ${releaseClass(event.group)} ${active ? "active" : ""}`}
          aria-label={`${event.name}, ${event.map}, ${when}`}
          {...hoverCard(() => (
            <>
              {runs.map((run) => (
                <div key={`${run.event.id}-${run.start}`}>
                  <strong>{run.event.name}</strong>
                  <p>
                    {run.event.map}, {clock(run.start)} to {clock(run.end)}
                  </p>
                </div>
              ))}
            </>
          ))}
          onClick={() => open(event, at)}
        >
          <i aria-hidden="true" />
          <span>{active ? "Now" : `${Math.ceil((start - now) / 60_000)}m`}</span>
        </button>
      ),
    };
  });
}

function MapSearch({ maps, onPick }: { maps: ZoneMap[]; onPick(found: Found): void }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => search(maps, query), [maps, query]);
  const pick = (found: Found) => {
    setQuery("");
    onPick(found);
  };
  return (
    <form
      className="map-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        if (results[0]) pick(results[0]);
      }}
    >
      <input
        type="search"
        aria-label="Find a map or place"
        placeholder="Find a map or place"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
      />
      {query.trim().length > 1 && (
        <ul>
          {results.map((found) => (
            <li key={found.key}>
              <button type="button" onClick={() => pick(found)}>
                <strong>{found.label}</strong>
                <small>{found.detail}</small>
              </button>
            </li>
          ))}
          {!results.length && <li className="muted">Nothing by that name.</li>}
        </ul>
      )}
    </form>
  );
}

function ChosenCard({ chosen, now, onClose }: { chosen: Chosen; now: number; onClose(): void }) {
  const close = (
    <button className="link" onClick={onClose}>
      Close
    </button>
  );
  if ("event" in chosen) {
    const { event } = chosen;
    const running = occurrences([event], now, now + 1)[0];
    const next = nextStart(event, now);
    return (
      <div className="map-chosen" role="region" aria-label={event.name}>
        <div>
          <h2>{event.name}</h2>
          <p>
            {event.map}. {running && `Happening now, ${countdown(running.end - now)} left. `}
            Next start in {countdown(next - now)}, at {clock(next)}.
          </p>
        </div>
        <CopyWaypoint event={event} />
        <TrackEvent event={event} />
        <WikiLink title={event.wiki} />
        {close}
      </div>
    );
  }
  const { map, place } = chosen;
  const levels = levelRange(map);
  // Vistas and the like have no page of their own, so those link to the map's page.
  const named = place && ["waypoint", "landmark", "dungeon"].includes(place.kind);
  return (
    <div className="map-chosen" role="region" aria-label={place?.name ?? map.name}>
      <div>
        <h2>{place?.name ?? map.name}</h2>
        <p>
          {place ? `${KINDS.find((k) => k.kind === place.kind)!.one} in ${map.name}` : map.region}
          {levels && `. ${levels}`}
        </p>
      </div>
      {place?.link && <CopyLink link={place.link} label="Copy chat link" />}
      <WikiLink title={named ? place.name : map.name} />
      {close}
    </div>
  );
}
