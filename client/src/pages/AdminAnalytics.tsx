import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { LineChart, dayLabel } from "../components/LineChart";
import { Card, Loaded, Pills } from "../components/ui";
import { api } from "../lib/api";
import { date, number, percent } from "../lib/format";
import type { Engagement, PageUsage, Usage } from "../lib/types";
import { PAGE_NAMES } from "../lib/usage";

const pageName = (page: string) => PAGE_NAMES[page] ?? page;
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${number(Math.floor(minutes / 60))}h ${minutes % 60}m`;
}

export function Analytics() {
  const [days, setDays] = useState(30);
  const [platform, setPlatform] = useState("all");
  const params = new URLSearchParams({ days: String(days), platform, tz: TIME_ZONE });
  const usage = useQuery({
    queryKey: ["admin", "analytics", String(params)],
    queryFn: () => api<Usage>(`/admin/analytics?${params}`),
    staleTime: 0,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  const engagement = useQuery({
    queryKey: ["admin", "engagement"],
    queryFn: () => api<Engagement>("/admin/engagement"),
    staleTime: 0,
  });
  return (
    <>
      <div className="event-tools">
        <Pills
          label="Time range"
          value={days}
          onChange={setDays}
          options={[
            [7, "7 days"],
            [30, "30 days"],
            [90, "90 days"],
            [365, "1 year"],
          ]}
        />
        <Pills
          label="Where"
          value={platform}
          onChange={setPlatform}
          options={[
            ["all", "Website and app"],
            ["web", "Website"],
            ["app", "App"],
          ]}
        />
      </div>
      <Loaded query={usage}>
        {(data) =>
          data.since ? (
            <UsageReport usage={data} days={days} />
          ) : (
            <Card title="Page views">
              <p className="muted">Nothing counted yet. Numbers show up here once people start opening pages.</p>
            </Card>
          )
        }
      </Loaded>
      <Loaded query={engagement}>{(data) => <EngagementReport engagement={data} />}</Loaded>
    </>
  );
}

type Metric = "players" | "visits" | "views";
const METRICS: [Metric, string][] = [
  ["players", "Signed-in players"],
  ["visits", "Visits"],
  ["views", "Page views"],
];

function UsageReport({ usage, days }: { usage: Usage; days: number }) {
  const [metric, setMetric] = useState<Metric>("players");
  const { totals, previous, sources } = usage;
  const here = usage.live.reduce((sum, page) => sum + page.people, 0);
  const versus = `the ${days} days before`;
  return (
    <>
      <dl className="stats">
        <Stat label="Signed-in players" now={totals.players} before={previous?.players} versus={versus} />
        <Stat label="Visits" now={totals.visits} before={previous?.visits} versus={versus} />
        <Stat label="Page views" now={totals.views} before={previous?.views} versus={versus} />
        <Stat
          label="Visits without signing in"
          now={totals.guestVisits}
          before={previous?.guestVisits}
          versus={versus}
        />
        <Stat
          label="Typical visit"
          now={totals.visitSeconds}
          before={previous?.visitSeconds}
          versus={versus}
          format={duration}
        />
        <div>
          <dt>Pages per visit</dt>
          <dd>{totals.visits ? (totals.views / totals.visits).toFixed(1) : "0"}</dd>
        </div>
      </dl>
      <Card title="Right now">
        {here ? (
          <p className="live">
            <b>
              {number(here)} {here === 1 ? "person" : "people"} here
            </b>
            {usage.live.map(({ page, people }) => (
              <span key={page}>
                {pageName(page)}: <strong>{number(people)}</strong>
              </span>
            ))}
          </p>
        ) : (
          <p className="muted">Nobody has a page open.</p>
        )}
      </Card>
      <Card title="Day by day" aside={<Pills label="Show" value={metric} onChange={setMetric} options={METRICS} />}>
        <LineChart
          label={METRICS.find(([key]) => key === metric)![1]}
          tone="gold"
          points={usage.daily.map((row) => ({ day: row.day, value: row[metric] }))}
          format={number}
          formatChange={(value) => (value > 0 ? `+${number(value)}` : number(value))}
        />
        <small>
          Counting since {date(usage.since!)}. Today isn't over yet, and the admin panel itself isn't counted.
        </small>
      </Card>
      <Pages pages={usage.pages} compare={previous !== null} versus={versus} />
      <Card title="Busiest times">
        <Heatmap hours={usage.hours} />
      </Card>
      <div className="grid two">
        <Card title="Where visits start">
          <Ranking rows={visitsOf(usage.pages, "starts")} />
        </Card>
        <Card title="Last page of a visit">
          <Ranking rows={visitsOf(usage.pages, "ends")} />
        </Card>
        <Card title="Website or app">
          <Ranking
            rows={sources.platforms.map((row) => [
              { web: "Website", ios: "iPhone app", android: "Android app" }[row.name] ?? row.name,
              row.visits,
            ])}
          />
        </Card>
        <Card title="Website devices">
          <Ranking rows={sources.devices.map((row) => [row.name, row.visits])} />
        </Card>
        <Card title="Browsers">
          <Ranking rows={sources.browsers.map((row) => [row.name, row.visits])} />
        </Card>
        <Card title="Sites that sent people here">
          <Ranking rows={sources.referrers.map((row) => [row.name, row.visits])} />
        </Card>
        {sources.versions.length > 0 && (
          <Card title="App versions">
            <Ranking rows={sources.versions.map((row) => [row.name, row.visits])} />
          </Card>
        )}
      </div>
      <Card title="Most active players">
        {usage.people.length ? (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Player</th>
                  <th>Opens most</th>
                  <th className="num">Visits</th>
                  <th className="num">Page views</th>
                  <th className="num">Time</th>
                </tr>
              </thead>
              <tbody>
                {usage.people.map((person) => (
                  <tr key={person.id}>
                    <td>
                      <Link to={`/admin/users/${person.id}`}>{person.displayName}</Link>
                    </td>
                    <td>{pageName(person.favorite)}</td>
                    <td className="num">{number(person.visits)}</td>
                    <td className="num">{number(person.views)}</td>
                    <td className="num">{duration(person.seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No signed-in players in this time.</p>
        )}
      </Card>
    </>
  );
}

const visitsOf = (pages: PageUsage[], key: "starts" | "ends") =>
  pages
    .filter((page) => page[key] > 0)
    .sort((a, b) => b[key] - a[key])
    .slice(0, 8)
    .map((page): [string, number] => [pageName(page.page), page[key]]);

function Trend({ now, before, versus }: { now: number; before: number | undefined; versus: string }) {
  // Without anything to compare with, a percentage would only mislead.
  if (!before) return null;
  const change = Math.round((now / before - 1) * 100);
  const tone = change > 0 ? "up" : change < 0 ? "down" : "";
  return (
    <small className={tone} title={`Compared with ${versus}`}>
      {change > 0 ? "+" : ""}
      {number(change)}%<span className="sr-only"> compared with {versus}</span>
    </small>
  );
}

const Stat = ({
  label,
  now,
  before,
  versus,
  format = number,
}: {
  label: string;
  now: number;
  before: number | undefined;
  versus: string;
  format?: (value: number) => ReactNode;
}) => (
  <div>
    <dt>{label}</dt>
    <dd>
      {format(now)}
      <Trend now={now} before={before} versus={versus} />
    </dd>
  </div>
);

const COLUMNS: ["views" | "players" | "visits" | "seconds", string][] = [
  ["views", "Views"],
  ["players", "Players"],
  ["visits", "Visits"],
  ["seconds", "Typical time"],
];

function Pages({ pages, compare, versus }: { pages: PageUsage[]; compare: boolean; versus: string }) {
  const [sort, setSort] = useState<(typeof COLUMNS)[number][0]>("views");
  const total = pages.reduce((sum, page) => sum + page.views, 0);
  const used = pages.filter((page) => page.views).sort((a, b) => b[sort] - a[sort]);
  const unused = pages.filter((page) => !page.views && page.page !== "other");
  return (
    <Card title="Pages">
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>Page</th>
              {COLUMNS.map(([key, label]) => (
                <th key={key} className="num" aria-sort={sort === key ? "descending" : undefined}>
                  <button onClick={() => setSort(key)}>{label}</button>
                </th>
              ))}
              {compare && <th className="num">Change</th>}
            </tr>
          </thead>
          <tbody>
            {used.map((page) => (
              <tr key={page.page}>
                <td className="page-share">
                  {pageName(page.page)} <span className="muted">{percent(page.views, total)}%</span>
                  <div className="bar">
                    <span style={{ width: `${(page.views / total) * 100}%` }} />
                  </div>
                </td>
                <td className="num">{number(page.views)}</td>
                <td className="num">{number(page.players)}</td>
                <td className="num">{number(page.visits)}</td>
                <td className="num">{duration(page.seconds)}</td>
                {compare && (
                  <td className="num">
                    {page.viewsBefore ? <Trend now={page.views} before={page.viewsBefore} versus={versus} /> : "New"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {unused.length > 0 && (
        <p className="muted">Nobody opened: {unused.map((page) => pageName(page.page)).join(", ")}.</p>
      )}
    </Card>
  );
}

function Ranking({ rows, of }: { rows: [string, number][]; of?: number }) {
  if (!rows.length) return <p className="muted">Nothing in this time.</p>;
  const total = of ?? rows.reduce((sum, [, count]) => sum + count, 0);
  return (
    <ul className="ranking">
      {rows.map(([name, count]) => (
        <li key={name}>
          <div>
            <span>{name}</span>
            <span>
              <strong>{number(count)}</strong> <span className="muted">{percent(count, total)}%</span>
            </span>
          </div>
          <div className="bar">
            <span style={{ width: `${percent(count, total)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

// 2024 began on a Monday, like the week here.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(Date.UTC(2024, 0, i + 1)).toLocaleDateString([], { weekday: "short", timeZone: "UTC" }),
);
const hourLabel = (hour: number) =>
  new Date(Date.UTC(2024, 0, 1, hour)).toLocaleTimeString([], { hour: "numeric", timeZone: "UTC" });

function Heatmap({ hours }: { hours: Usage["hours"] }) {
  const [picked, setPicked] = useState<{ weekday: number; hour: number } | null>(null);
  const views = new Map(hours.map((row) => [`${row.weekday} ${row.hour}`, row.views]));
  const busiest = hours.reduce((best, row) => (row.views > best.views ? row : best), { weekday: 1, hour: 0, views: 0 });
  if (!busiest.views) return <p className="muted">Nothing in this time.</p>;
  const shown = picked ?? busiest;
  const summary = `${WEEKDAYS[shown.weekday - 1]} at ${hourLabel(shown.hour)}: ${number(views.get(`${shown.weekday} ${shown.hour}`) ?? 0)} page views`;
  return (
    <>
      <p>{picked ? summary : `Busiest is ${summary}`}</p>
      <div className="table-scroll">
        <div className="heatmap" role="img" aria-label={`Page views by weekday and hour. Busiest is ${summary}`}>
          <span />
          {Array.from({ length: 24 }, (_, hour) => (
            <small key={hour}>{hour % 6 ? "" : hourLabel(hour)}</small>
          ))}
          {WEEKDAYS.map((name, i) => [
            <small key={name}>{name}</small>,
            ...Array.from({ length: 24 }, (_, hour) => (
              <i
                key={`${name}${hour}`}
                style={{ "--level": (views.get(`${i + 1} ${hour}`) ?? 0) / busiest.views } as object}
                onPointerEnter={() => setPicked({ weekday: i + 1, hour })}
                onPointerLeave={() => setPicked(null)}
              />
            )),
          ])}
        </div>
      </div>
      <small>Hours are in your time zone. Darker means more page views.</small>
    </>
  );
}

const FEATURES: [keyof Engagement["features"], string][] = [
  ["stars", "Starred an event"],
  ["achievements", "Tracked an achievement"],
  ["goals", "Made a goal"],
  ["watches", "Watched a price"],
  ["alerts", "Turned alerts on"],
  ["accounts", "Connected more than one GW2 account"],
];

function EngagementReport({ engagement: { funnel, features, retention, popular } }: { engagement: Engagement }) {
  return (
    <>
      <div className="grid two">
        <Card title="From sign-up to regular" aside={<small>All time</small>}>
          <Ranking
            of={funnel.signedUp}
            rows={[
              ["Signed up", funnel.signedUp],
              ["Connected a GW2 account", funnel.connected],
              ["Came back after the first day", funnel.cameBack],
              ["Still here this week", funnel.activeNow],
            ]}
          />
        </Card>
        <Card title="Features players use" aside={<small>All time</small>}>
          <Ranking
            of={funnel.signedUp}
            rows={FEATURES.map(([key, label]): [string, number] => [label, features[key]]).sort((a, b) => b[1] - a[1])}
          />
        </Card>
        {(
          [
            ["Most starred events", popular.events],
            ["Most planned goals", popular.goals],
            ["Most watched prices", popular.watches],
          ] as const
        ).map(
          ([title, rows]) =>
            rows.length > 0 && (
              <Card key={title} title={title}>
                <Ranking of={funnel.signedUp} rows={rows.map((row) => [row.name, row.players])} />
              </Card>
            ),
        )}
      </div>
      <Card title="Do new players keep coming back?">
        <div className="table-scroll">
          <table className="table retention">
            <thead>
              <tr>
                <th>Joined in the week of</th>
                <th>Players</th>
                {retention.map((_, i) => (
                  <th key={i}>{i ? `Week ${i + 1}` : "First week"}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {retention.map(({ week, joined, active }) => (
                <tr key={week}>
                  <td>{dayLabel(week)}</td>
                  <td>{number(joined)}</td>
                  {active.map((count, i) =>
                    count === null || !joined ? (
                      <td key={i} className="muted">
                        {joined ? "–" : ""}
                      </td>
                    ) : (
                      <td key={i} style={{ "--level": count / joined } as object} title={`${count} of ${joined}`}>
                        {percent(count, joined)}%
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>The share of each week's new players who opened a page. A dash means it wasn't counted yet.</small>
      </Card>
    </>
  );
}
