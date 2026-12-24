import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { date, number, percent } from "@shared/format";
import type { Engagement, PageUsage, Usage } from "@shared/types";
import { colors } from "@/lib/theme";
import { PAGE_NAMES } from "@/lib/usage";
import { LineChart, dayLabel } from "../LineChart";
import { Bold, Text } from "../Text";
import { Card, Loaded, Muted, Pills, Row, Select } from "../ui";
import { Ranking, Share, useAdmin } from "./shared";

const pageName = (page: string) => PAGE_NAMES[page] ?? page;
const TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

function duration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes}m` : `${number(Math.floor(minutes / 60))}h ${minutes % 60}m`;
}

export function Analytics() {
  const [days, setDays] = useState(30);
  const [platform, setPlatform] = useState<"all" | "web" | "app">("all");
  const usage = useAdmin<Usage>(
    `/analytics?days=${days}&platform=${platform}&tz=${encodeURIComponent(TIME_ZONE)}`,
    60_000,
  );
  const engagement = useAdmin<Engagement>("/engagement");
  return (
    <>
      <Card>
        <Pills
          even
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
          even
          label="Where"
          value={platform}
          onChange={setPlatform}
          options={[
            ["all", "Both"],
            ["web", "Website"],
            ["app", "App"],
          ]}
        />
      </Card>
      <Loaded query={usage}>
        {(data) =>
          data.since ? (
            <UsageReport usage={data} days={days} />
          ) : (
            <Card title="Page views">
              <Muted>Nothing counted yet. Numbers show up here once people start opening pages.</Muted>
            </Card>
          )
        }
      </Loaded>
      <Loaded query={engagement}>{(data) => <EngagementReport engagement={data} />}</Loaded>
    </>
  );
}

const count = (n: number, of: string) => `${number(n)} ${of}${n === 1 ? "" : "s"}`;

type Metric = "players" | "visits" | "views";
const METRICS: [Metric, string][] = [
  ["players", "Players"],
  ["visits", "Visits"],
  ["views", "Page views"],
];

function UsageReport({ usage, days }: { usage: Usage; days: number }) {
  const [metric, setMetric] = useState<Metric>("players");
  const { totals, previous, sources, live } = usage;
  const here = live.reduce((sum, page) => sum + page.people, 0);
  const named = (rows: { name: string; visits: number }[]) =>
    rows.map(({ name, visits }): [string, number] => [name, visits]);
  const rankings: [string, [string, number][]][] = [
    ["Where visits start", visitsOf(usage.pages, "starts")],
    ["Last page of a visit", visitsOf(usage.pages, "ends")],
    [
      "Website or app",
      sources.platforms.map(({ name, visits }) => [
        { web: "Website", ios: "iPhone app", android: "Android app" }[name] ?? name,
        visits,
      ]),
    ],
    ["App versions", named(sources.versions)],
    ["Website devices", named(sources.devices)],
    ["Browsers", named(sources.browsers)],
    ["Sites that sent people here", named(sources.referrers)],
  ];
  return (
    <>
      <Card>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>
          <Stat label="Signed-in players" now={totals.players} before={previous?.players} />
          <Stat label="Visits" now={totals.visits} before={previous?.visits} />
          <Stat label="Page views" now={totals.views} before={previous?.views} />
          <Stat label="Visits without signing in" now={totals.guestVisits} before={previous?.guestVisits} />
          <Stat label="Typical visit" now={totals.visitSeconds} before={previous?.visitSeconds} format={duration} />
          <Stat
            label="Pages per visit"
            now={totals.visits ? totals.views / totals.visits : 0}
            format={(value) => value.toFixed(1)}
          />
        </View>
        {previous && <Muted>{`Percentages compare with the ${days} days before.`}</Muted>}
      </Card>
      <Card title="Right now">
        {here ? (
          <>
            <Text kind="figure">
              {number(here)} {here === 1 ? "person" : "people"} here
            </Text>
            <Text>{live.map(({ page, people }) => `${pageName(page)} ${number(people)}`).join(", ")}</Text>
          </>
        ) : (
          <Muted>Nobody has a page open.</Muted>
        )}
      </Card>
      <Card title="Day by day">
        <Pills even label="Show" value={metric} onChange={setMetric} options={METRICS} />
        {usage.daily.length > 0 && (
          <LineChart
            label={METRICS.find(([key]) => key === metric)![1]}
            tone="gold"
            points={usage.daily.map((row) => ({ day: row.day, value: row[metric] }))}
            format={number}
            formatChange={(value) => (value > 0 ? `+${number(value)}` : number(value))}
          />
        )}
        <Muted>
          Counting since {date(usage.since!)}. Today isn't over yet, and the admin panel itself isn't counted.
        </Muted>
      </Card>
      <Pages pages={usage.pages} compare={previous !== null} />
      <Card title="Busiest times">
        <Heatmap hours={usage.hours} />
      </Card>
      {rankings.map(
        ([title, rows]) =>
          rows.length > 0 && (
            <Card key={title} title={title}>
              <Ranking rows={rows} />
            </Card>
          ),
      )}
      <Card title="Most active players">
        {usage.people.length ? (
          <View>
            {usage.people.map((person, i) => (
              <Row
                key={person.id}
                last={i === usage.people.length - 1}
                onPress={() => router.push({ pathname: "/admin/[id]", params: { id: person.id } })}
              >
                <Text kind="strong">{person.displayName}</Text>
                <Text kind="small">
                  {count(person.visits, "visit")}, {count(person.views, "page view")}, {duration(person.seconds)}. Opens{" "}
                  {pageName(person.favorite)} most.
                </Text>
              </Row>
            ))}
          </View>
        ) : (
          <Muted>No signed-in players in this time.</Muted>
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

/** Goes inside a Text. Without anything to compare with, a percentage would only mislead. */
function Trend({ now, before }: { now: number; before: number | undefined }) {
  if (!before) return null;
  const change = Math.round((now / before - 1) * 100);
  return (
    <Text kind="small" color={change > 0 ? colors.green : change < 0 ? colors.bad : undefined}>
      {change > 0 ? "+" : ""}
      {number(change)}%
    </Text>
  );
}

const Stat = ({
  label,
  now,
  before,
  format = number,
}: {
  label: string;
  now: number;
  before?: number;
  format?(value: number): string;
}) => (
  <View style={{ width: "50%", paddingRight: 8 }}>
    <Text kind="small">{label}</Text>
    <Text kind="figure">
      {format(now)} <Trend now={now} before={before} />
    </Text>
  </View>
);

type Column = "views" | "players" | "visits" | "seconds";
const FEW = 10;

function Pages({ pages, compare }: { pages: PageUsage[]; compare: boolean }) {
  const [sort, setSort] = useState<Column>("views");
  const [all, setAll] = useState(false);
  const total = pages.reduce((sum, page) => sum + page.views, 0);
  const used = pages.filter((page) => page.views).sort((a, b) => b[sort] - a[sort]);
  const unused = pages.filter((page) => !page.views && page.page !== "other");
  const shown = all ? used : used.slice(0, FEW);
  return (
    <Card title="Pages">
      <Select
        label="Sort pages by"
        value={sort}
        onChange={setSort}
        options={[
          ["views", "Most views"],
          ["players", "Most players"],
          ["visits", "Most visits"],
          ["seconds", "Longest typical time"],
        ]}
      />
      {shown.map((page) => (
        <View key={page.page} style={{ gap: 3 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
            <Text kind="strong" style={{ flex: 1 }}>
              {pageName(page.page)} <Text kind="small">{percent(page.views, total)}%</Text>
            </Text>
            <Text>
              <Bold>{number(page.views)}</Bold>{" "}
              {compare &&
                (page.viewsBefore ? (
                  <Trend now={page.views} before={page.viewsBefore} />
                ) : (
                  <Text kind="small">New</Text>
                ))}
            </Text>
          </View>
          <Share part={page.views / total} />
          <Text kind="small">
            {count(page.players, "player")}, {count(page.visits, "visit")}, {duration(page.seconds)} typical
          </Text>
        </View>
      ))}
      {used.length > FEW && (
        <Pressable accessibilityRole="button" onPress={() => setAll(!all)} hitSlop={10}>
          <Text kind="link">{all ? "Show fewer" : `Show all ${used.length} pages`}</Text>
        </Pressable>
      )}
      {unused.length > 0 && <Muted>{`Nobody opened: ${unused.map((page) => pageName(page.page)).join(", ")}.`}</Muted>}
    </Card>
  );
}

// 2024 began on a Monday, like the week here.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(Date.UTC(2024, 0, i + 1)).toLocaleDateString([], { weekday: "short", timeZone: "UTC" }),
);
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const hourLabel = (hour: number) =>
  new Date(Date.UTC(2024, 0, 1, hour)).toLocaleTimeString([], { hour: "numeric", timeZone: "UTC" });

function Heatmap({ hours }: { hours: Usage["hours"] }) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<{ weekday: number; hour: number } | null>(null);
  const views = new Map(hours.map((row) => [`${row.weekday} ${row.hour}`, row.views]));
  const busiest = hours.reduce((best, row) => (row.views > best.views ? row : best), { weekday: 1, hour: 0, views: 0 });
  if (!busiest.views) return <Muted>Nothing in this time.</Muted>;
  const shown = picked ?? busiest;
  const summary = `${WEEKDAYS[shown.weekday - 1]} at ${hourLabel(shown.hour)}: ${number(views.get(`${shown.weekday} ${shown.hour}`) ?? 0)} page views`;
  const ROW = 22;
  return (
    <>
      <Text>{picked ? summary : `Busiest is ${summary}`}</Text>
      <View style={{ flexDirection: "row", gap: 6 }}>
        <View>
          {WEEKDAYS.map((name) => (
            <Text key={name} kind="small" maxFontSizeMultiplier={1} style={{ height: ROW, lineHeight: ROW }}>
              {name}
            </Text>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <Pressable
            accessibilityRole="image"
            accessibilityLabel={`Page views by weekday and hour. Busiest is ${summary}`}
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            onPress={({ nativeEvent: { locationX, locationY } }) =>
              setPicked({
                weekday: Math.max(1, Math.min(7, Math.floor(locationY / ROW) + 1)),
                hour: Math.max(0, Math.min(23, Math.floor((locationX / width) * 24))),
              })
            }
          >
            <View pointerEvents="none">
              {WEEKDAYS.map((name, i) => (
                <View key={name} style={{ flexDirection: "row", height: ROW, paddingBottom: 2, gap: 2 }}>
                  {HOURS.map((hour) => {
                    const level = (views.get(`${i + 1} ${hour}`) ?? 0) / busiest.views;
                    const on = picked?.weekday === i + 1 && picked.hour === hour;
                    return (
                      <View
                        key={hour}
                        style={{
                          flex: 1,
                          borderRadius: 2,
                          backgroundColor: level ? `rgba(142,42,30,${0.12 + level * 0.88})` : colors.well,
                          borderWidth: on ? 2 : 0,
                          borderColor: colors.dark,
                        }}
                      />
                    );
                  })}
                </View>
              ))}
            </View>
          </Pressable>
          <View style={{ flexDirection: "row" }}>
            {[0, 6, 12, 18].map((hour) => (
              <Text key={hour} kind="small" maxFontSizeMultiplier={1} style={{ flex: 1 }}>
                {hourLabel(hour)}
              </Text>
            ))}
          </View>
        </View>
      </View>
      <Muted>Hours are in your time zone. Darker means more page views. Tap a square to read it.</Muted>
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
  const favorites: [string, { name: string; players: number }[]][] = [
    ["Most starred events", popular.events],
    ["Most planned goals", popular.goals],
    ["Most watched prices", popular.watches],
  ];
  return (
    <>
      <Card title="From sign-up to regular" aside={<Muted>All time</Muted>}>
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
      <Card title="Features players use" aside={<Muted>All time</Muted>}>
        <Ranking
          of={funnel.signedUp}
          rows={FEATURES.map(([key, label]): [string, number] => [label, features[key]]).sort((a, b) => b[1] - a[1])}
        />
      </Card>
      {favorites.map(
        ([title, rows]) =>
          rows.length > 0 && (
            <Card key={title} title={title}>
              <Ranking of={funnel.signedUp} rows={rows.map((row) => [row.name, row.players])} />
            </Card>
          ),
      )}
      <Card title="Do new players come back?">
        <Retention rows={retention} />
        <Muted>
          The share of each week's new players who opened a page, by week since they joined. A dash means it wasn't
          counted yet.
        </Muted>
      </Card>
    </>
  );
}

const Retention = ({ rows }: { rows: Engagement["retention"] }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
    <View>
      <View style={{ flexDirection: "row", gap: 3, marginBottom: 3 }}>
        <Text kind="small" style={{ width: 62 }}>
          Joined
        </Text>
        <Text kind="small" style={{ width: 52 }}>
          Players
        </Text>
        {rows.map((_, i) => (
          <Text key={i} kind="small" style={{ width: 52, textAlign: "center" }}>
            {`Wk ${i + 1}`}
          </Text>
        ))}
      </View>
      {rows.map(({ week, joined, active }) => (
        <View key={week} style={{ flexDirection: "row", alignItems: "center", gap: 3, marginBottom: 3 }}>
          <Text style={{ width: 62 }}>{dayLabel(week)}</Text>
          <Text style={{ width: 52 }}>{number(joined)}</Text>
          {active.map((count, i) => {
            const level = joined && count ? count / joined : 0;
            return (
              <View
                key={i}
                style={{
                  width: 52,
                  height: 30,
                  borderRadius: 4,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: level ? `rgba(168,117,22,${0.15 + level * 0.5})` : undefined,
                }}
              >
                <Text>{!joined ? "" : count === null ? "–" : `${percent(count, joined)}%`}</Text>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  </ScrollView>
);
