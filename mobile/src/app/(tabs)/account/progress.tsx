import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { change, inRange, type Point } from "@shared/chart";
import { hours, number } from "@shared/format";
import type { PlaySession, ProgressDay, ProgressHistory } from "@shared/types";
import { LineChart, dayLabel } from "@/components/LineChart";
import { Change, CoinChange, EarlierSession, SessionDetails, sessionTime } from "@/components/sessions";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Coins, Facts, Loaded, Muted, Pills, Problem, Select } from "@/components/ui";
import { serverNow, usePlayerData } from "@/lib/api";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { colors } from "@/lib/theme";

const GOLD = 10_000;

const pointsOf = <T extends { day: string }>(rows: T[], pick: (row: T) => number | null): Point[] =>
  rows.flatMap((row) => {
    const value = pick(row);
    return value === null ? [] : [{ day: row.day, value }];
  });

export default function Progress() {
  const query = usePlayerData<ProgressHistory>("/progress");
  const since = query.data?.days[0]?.day;
  return (
    <Screen title="Progress" note={since ? `Keeping track since ${dayLabel(since, true)}` : null}>
      <Sessions />
      <Loaded query={query}>
        {(history) => (
          <>
            <Problem>{history.problem}</Problem>
            <History history={history} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Sessions() {
  const query = usePlayerData<{ sessions: PlaySession[] }>("/sessions");
  return (
    <Loaded query={query}>
      {({ sessions: [latest, ...earlier] }) => (
        <>
          <Card
            title={latest && serverNow() - Date.parse(latest.endedAt) < 30 * 60_000 ? "This session" : "Last session"}
          >
            {latest ? (
              <>
                <Muted>{sessionTime(latest)}</Muted>
                <SessionDetails key={latest.id} session={latest} />
              </>
            ) : (
              <Muted>Play for a while, then sync. What you earned shows up here.</Muted>
            )}
          </Card>
          {earlier.length > 0 && (
            <Card title="Earlier sessions">
              <View>
                {earlier.map((session, i) => (
                  <EarlierSession key={session.id} session={session} last={i === earlier.length - 1} />
                ))}
              </View>
            </Card>
          )}
        </>
      )}
    </Loaded>
  );
}

function History({ history }: { history: ProgressHistory }) {
  const [range, setRange] = useState(30);
  const days = inRange(history.days, range, serverNow());
  const chosen = usePrefs().currency;
  const currency = history.currencies.find((c) => c.id === chosen) ?? history.currencies[0];
  const missed = days.some((day, i) => i > 0 && Date.parse(day.day) - Date.parse(days[i - 1]!.day) > 86_400_000);

  const moved = (
    [
      ["Gold", change(days, (d) => d.coins), (v) => <CoinChange value={v} />],
      ["Achievement points", change(days, (d) => d.points), (v) => <Change value={v} />],
      ["Mastery points", change(days, (d) => d.masteryPoints), (v) => <Change value={v} />],
      ["WvW ranks", change(days, (d) => d.wvwRank), (v) => <Change value={v} />],
      ["Time played", change(days, (d) => d.playedSeconds), (v) => hours(v)],
    ] as [string, number | null, (value: number) => ReactNode][]
  ).map(([label, value, show]): [string, ReactNode] | null => (value === null ? null : [label, show(value)]));

  return (
    <>
      <Card>
        <Pills
          even
          label="Time range"
          value={range}
          onChange={setRange}
          options={[
            [30, "30 days"],
            [90, "90 days"],
            [365, "Year"],
            [0, "All"],
          ]}
        />
        {moved.some(Boolean) ? (
          <Facts facts={moved} />
        ) : (
          <Muted>Mistlog saves your numbers every day. Come back tomorrow to see what changed.</Muted>
        )}
      </Card>
      <ChartCard
        title="Gold"
        points={pointsOf(days, (d) => d.coins)}
        tone="gold"
        coins
        empty="Needs a key with the wallet permission."
      />
      <ChartCard
        title="Achievement points"
        points={pointsOf(days, (d) => d.points)}
        tone="red"
        empty="Needs a key with the progression permission."
      />
      {currency && (
        <CurrencyCard
          key={currency.id}
          id={currency.id}
          name={currency.name}
          range={range}
          picker={
            <Select
              label="Currency"
              value={currency.id}
              onChange={(id) => setPrefs({ currency: id })}
              options={history.currencies.map((c) => [c.id, c.name])}
            />
          }
        />
      )}
      <DayTable days={days} missed={missed} />
    </>
  );
}

function ChartCard({
  title,
  label = title,
  points,
  tone,
  coins,
  empty,
  picker,
}: {
  title: string;
  label?: string;
  points: Point[];
  tone: "gold" | "red" | "blue";
  coins?: boolean;
  empty: string;
  picker?: ReactNode;
}) {
  const latest = points[points.length - 1];
  return (
    <Card title={title}>
      {picker}
      {!latest ? (
        <Muted>{empty}</Muted>
      ) : points.length > 1 ? (
        <LineChart
          label={label}
          points={points}
          tone={tone}
          unit={coins ? GOLD : 1}
          format={(value) => (coins ? <Coins copper={value} /> : number(value))}
          formatChange={(value) => (coins ? <CoinChange value={value} /> : <Change value={value} />)}
        />
      ) : (
        <>
          <Text kind="figure">{coins ? <Coins copper={latest.value} /> : number(latest.value)}</Text>
          <Muted>{`First reading saved ${dayLabel(latest.day)}. The line starts with the next day's.`}</Muted>
        </>
      )}
    </Card>
  );
}

function CurrencyCard({ id, name, range, picker }: { id: number; name: string; range: number; picker: ReactNode }) {
  const query = usePlayerData<{ days: { day: string; value: number | null }[] }>(`/progress/currencies/${id}`);
  return (
    <Loaded query={query}>
      {({ days }) => (
        <ChartCard
          title="Other currencies"
          label={name}
          points={pointsOf(inRange(days, range, serverNow()), (d) => d.value)}
          tone="blue"
          empty="No readings in this range."
          picker={picker}
        />
      )}
    </Loaded>
  );
}

const PAGE = 14;

/** The numbers behind the lines, newest first. */
function DayTable({ days, missed }: { days: ProgressDay[]; missed: boolean }) {
  const [limit, setLimit] = useState(0);
  const shown = [...days].reverse().slice(0, limit);
  const more = days.length > limit;
  return (
    <Card title="Day by day">
      {missed && (
        <Muted>Paler lines cross days with no reading. Mistlog can only save a day's numbers while it's running.</Muted>
      )}
      {shown.length > 0 && (
        <View>
          {shown.map((day, i) => (
            <View
              key={day.day}
              style={[
                { paddingVertical: 8 },
                i < shown.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line },
              ]}
            >
              <Text kind="strong">{dayLabel(day.day, true)}</Text>
              <Text kind="small">
                {day.coins === null ? "No gold reading" : <Coins copper={day.coins} />}
                {day.points !== null && `, ${number(day.points)} achievement points`}
                {day.masteryPoints !== null && `, ${number(day.masteryPoints)} mastery`}
                {day.wvwRank !== null && `, WvW rank ${number(day.wvwRank)}`}
              </Text>
            </View>
          ))}
        </View>
      )}
      {more && <Button onPress={() => setLimit(limit + PAGE)}>{limit ? "Show more" : "Show the numbers"}</Button>}
    </Card>
  );
}
