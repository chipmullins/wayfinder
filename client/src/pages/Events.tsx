import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useContext, useMemo, useState } from "react";
import { ReminderSetting } from "../components/alerts";
import { CopyWaypoint, EventRow, TrackEvent } from "../components/events";
import { hoverCard } from "../components/HoverCard";
import { Card, Loaded, PageTitle, Pills, WikiLink, useNow } from "../components/ui";
import { SelectedAccount, api, useEvents, useMe } from "../lib/api";
import { clock, countdown } from "../lib/format";
import { releaseClass } from "../lib/release";
import { comingUp, happeningNow, nextStart, occurrences, type Occurrence } from "../lib/timer";
import type { Dailies, EventSchedule, GameEvent } from "../lib/types";

const HOUR = 3_600_000;
const ALL = "All events";
const TRACKED = "Tracked";

export function Events() {
  const schedule = useEvents();
  return (
    <>
      <PageTitle note="Times are shown in your own time zone.">Event timer</PageTitle>
      <Loaded query={schedule}>{(data) => <Timer schedule={data} />}</Loaded>
    </>
  );
}

/** Which events the API says are already done today. Empty when signed out. */
function useDone(): Set<string> {
  const account = useContext(SelectedAccount)?.account;
  const { data } = useQuery({
    queryKey: ["player", account?.id, account?.lastSyncedAt, "/dailies"],
    queryFn: () => api<Dailies>(`/accounts/${account!.id}/dailies`),
    enabled: Boolean(account),
  });
  return useMemo(
    () => new Set([...(data?.worldBosses ?? []), ...(data?.mapChests ?? [])].filter((c) => c.done).map((c) => c.id)),
    [data],
  );
}

function Timer({ schedule }: { schedule: EventSchedule }) {
  const now = useNow();
  const signedIn = Boolean(useMe().data?.user);
  const finished = useDone();
  const [group, setGroup] = useState(ALL);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"list" | "timeline">("timeline");
  const [hideDone, setHideDone] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const isDone = (event: GameEvent) => finished.has(event.worldBoss ?? "") || finished.has(event.mapChest ?? "");
  const groups = [...new Set(schedule.events.map((event) => event.group))];
  const needle = query.trim().toLowerCase();
  const events = schedule.events.filter(
    (event) =>
      (group === ALL || (group === TRACKED ? schedule.tracked.includes(event.id) : event.group === group)) &&
      (!hideDone || !isDone(event)) &&
      `${event.name} ${event.map}`.toLowerCase().includes(needle),
  );

  const row = (run: Occurrence) => {
    const key = `${run.event.id}-${run.start}`;
    return (
      <li key={key}>
        <EventRow
          run={run}
          now={now}
          done={isDone(run.event)}
          open={open === key}
          onOpen={() => setOpen(open === key ? null : key)}
        />
        {open === key && <Details event={run.event} now={now} />}
      </li>
    );
  };

  return (
    <>
      <div className="event-tools">
        <Pills
          label="View"
          value={view}
          onChange={setView}
          options={[
            ["timeline", "Timeline"],
            ["list", "List"],
          ]}
        />
        <label>
          Show{" "}
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option>{ALL}</option>
            {signedIn && <option>{TRACKED}</option>}
            {groups.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <input
          type="search"
          aria-label="Find an event or map"
          placeholder="Find an event or map"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {finished.size > 0 && (
          <label className="check">
            <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide done today
          </label>
        )}
        {signedIn && <ReminderSetting />}
      </div>
      {!events.length ? (
        <Card>
          <p className="muted">
            {group === TRACKED && !needle
              ? "You aren't tracking any events. Star one to add it here."
              : "No events match."}
          </p>
        </Card>
      ) : view === "timeline" ? (
        <Timeline events={events} now={now} isDone={isDone} />
      ) : (
        <div className="grid two">
          <Card title="Happening now">
            <ul className="event-list">{happeningNow(events, now).map(row)}</ul>
          </Card>
          <Card title="Coming up in the next 2 hours">
            <ul className="event-list">{comingUp(events, now, 2 * HOUR).map(row)}</ul>
          </Card>
        </div>
      )}
    </>
  );
}

const ShowOnMap = ({ event }: { event: GameEvent }) =>
  event.waypoint ? <Link to={`/map?event=${event.id}`}>Show on map</Link> : null;

function Details({ event, now }: { event: GameEvent; now: number }) {
  const upcoming = occurrences([event], now, now + 24 * HOUR).filter((run) => run.start > now);
  return (
    <div className="event-details">
      <p>Next starts: {upcoming.map((run) => clock(run.start)).join(", ")}</p>
      <ShowOnMap event={event} /> <WikiLink title={event.wiki}>Open on the wiki</WikiLink>
    </div>
  );
}

const PAST = 0.25 * HOUR;
const AHEAD = 2 * HOUR;

function Timeline({ events, now, isDone }: { events: GameEvent[]; now: number; isDone(event: GameEvent): boolean }) {
  const [chosen, setChosen] = useState<GameEvent | null>(null);
  const from = now - PAST;
  const span = PAST + AHEAD;
  const at = (time: number) => ((time - from) / span) * 100;
  const quarter = HOUR / 4;
  const ticks = Array.from({ length: 10 }, (_, i) => (Math.floor(from / quarter) + 1 + i) * quarter).filter(
    (time) => at(time) < 95,
  );
  // Leaves room for the current time, which has its own label.
  const nearNow = (time: number) => Math.abs(at(time) - at(now)) < 7;

  const lanes = Map.groupBy(events, (event) => event.group);
  return (
    <>
      <div className="timeline card">
        <div className="timeline-inner">
          <div className="ticks" aria-hidden="true">
            {ticks.map((time) => (
              <span key={time} style={{ left: `${at(time)}%` }}>
                {!nearNow(time) && clock(time)}
              </span>
            ))}
          </div>
          <div className="now-line" aria-hidden="true">
            <i />
            <b>{clock(now)}</b>
          </div>
          {[...lanes].map(([name, members]) => (
            <section key={name} className={`lane-group ${releaseClass(name)}`} aria-label={name}>
              <h2>{name}</h2>
              {pack(
                occurrences(members, from, from + span).filter((run) => at(run.start) < 98.5 && at(run.end) > 1.5),
              ).map((lane, i) => (
                <div className="lane" key={i}>
                  {lane.map((run) => {
                    const left = Math.max(0, at(run.start));
                    const active = run.start <= now && run.end > now;
                    const when = active
                      ? `${countdown(run.end - now)} left`
                      : run.start > now
                        ? `in ${countdown(run.start - now)}`
                        : "ended";
                    return (
                      <button
                        key={`${run.event.id}-${run.start}`}
                        className={`stroke ${active ? "active" : run.start > now ? "" : "past"} ${isDone(run.event) ? "done" : ""}`}
                        style={{ left: `${left}%`, width: `calc(${Math.min(100, at(run.end)) - left}% - 3px)` }}
                        aria-label={`${run.event.name}, ${run.event.map}, ${when}${isDone(run.event) ? ", done today" : ""}`}
                        {...hoverCard(() => (
                          <>
                            <strong>{run.event.name}</strong>
                            <p>{run.event.map}</p>
                            <p>
                              {clock(run.start)} to {clock(run.end)}, {when}
                              {isDone(run.event) && ". Done today"}
                            </p>
                          </>
                        ))}
                        onClick={() => setChosen(run.event)}
                      >
                        <span>{run.event.name}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </section>
          ))}
        </div>
      </div>
      {chosen && (
        <div className="card chosen" role="region" aria-label={chosen.name}>
          <div>
            <h2>{chosen.name}</h2>
            <p>
              {chosen.map}. Next start in {countdown(nextStart(chosen, now) - now)}, at {clock(nextStart(chosen, now))}.
            </p>
          </div>
          <CopyWaypoint event={chosen} />
          <ShowOnMap event={chosen} />
          <TrackEvent event={chosen} />
          <WikiLink title={chosen.wiki} />
          <button className="link" onClick={() => setChosen(null)}>
            Close
          </button>
        </div>
      )}
    </>
  );
}

function pack(runs: Occurrence[]): Occurrence[][] {
  const lanes: Occurrence[][] = [];
  for (const run of runs) {
    const free = lanes.find((lane) => lane.at(-1)!.end <= run.start);
    if (free) free.push(run);
    else lanes.push([run]);
  }
  return lanes;
}
