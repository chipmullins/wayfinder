import { useState, type ReactNode } from "react";
import { LineChart, dayLabel } from "../components/LineChart";
import { Change, CoinChange, CurrencyChanges, SessionItems, SessionSummary, sessionTime } from "../components/sessions";
import { Card, Coins, Loaded, Notice, PageTitle, Pills } from "../components/ui";
import { serverNow, usePlayerData } from "../lib/api";
import { change, inRange, type Point } from "../lib/chart";
import { hours, number, roughly } from "../lib/format";
import type { PlaySession, ProgressDay, ProgressHistory } from "../lib/types";

const CURRENCY_KEY = "wayfinder.currency";
const GOLD = 10_000;

const pointsOf = <T extends { day: string }>(rows: T[], pick: (row: T) => number | null): Point[] =>
  rows.flatMap((row) => {
    const value = pick(row);
    return value === null ? [] : [{ day: row.day, value }];
  });

export function Progress() {
  const query = usePlayerData<ProgressHistory>("/progress");
  const since = query.data?.days[0]?.day;
  return (
    <>
      <PageTitle note={since && `Mistlog has been keeping track since ${dayLabel(since, true)}.`}>Progress</PageTitle>
      <Sessions />
      <Loaded query={query}>
        {(history) => (
          <>
            {history.problem && <Notice>{history.problem}</Notice>}
            <History history={history} />
          </>
        )}
      </Loaded>
    </>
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
              <div className="session">
                <p className="muted">{sessionTime(latest)}</p>
                <SessionSummary session={latest} />
                <CurrencyChanges session={latest} />
                <SessionItems key={latest.id} id={latest.id} />
              </div>
            ) : (
              <p className="muted">Play for a while, then sync. What you earned shows up here.</p>
            )}
          </Card>
          {earlier.length > 0 && (
            <Card title="Earlier sessions">
              <ul className="session-list">
                {earlier.map((session) => (
                  <Earlier key={session.id} session={session} />
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
    </Loaded>
  );
}

function Earlier({ session }: { session: PlaySession }) {
  const [open, setOpen] = useState(false);
  return (
    <li>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>
          <span>{sessionTime(session)}</span>
          <small>
            {roughly(session.playedSeconds * 1000)} played
            {session.itemsGained > 0 &&
              `, ${number(session.itemsGained)} different ${session.itemsGained === 1 ? "item" : "items"} gained`}
          </small>
          <CoinChange value={session.coins} />
        </summary>
        {open && (
          <div className="session">
            <SessionSummary session={session} />
            <CurrencyChanges session={session} />
            <SessionItems id={session.id} />
          </div>
        )}
      </details>
    </li>
  );
}

function History({ history }: { history: ProgressHistory }) {
  const [range, setRange] = useState(30);
  const days = inRange(history.days, range, serverNow());
  const [stored, setStored] = useState(() => Number(localStorage.getItem(CURRENCY_KEY)));
  const currency = history.currencies.find((c) => c.id === stored) ?? history.currencies[0];
  const missed = days.some((day, i) => i > 0 && Date.parse(day.day) - Date.parse(days[i - 1]!.day) > 86_400_000);

  const moved: [string, ReactNode][] = (
    [
      ["Gold", change(days, (d) => d.coins), (v) => <CoinChange value={v} />],
      ["Achievement points", change(days, (d) => d.points), (v) => <Change value={v} />],
      ["Mastery points", change(days, (d) => d.masteryPoints), (v) => <Change value={v} />],
      ["WvW ranks", change(days, (d) => d.wvwRank), (v) => <Change value={v} />],
      ["Time played", change(days, (d) => d.playedSeconds), (v) => hours(v)],
    ] as [string, number | null, (value: number) => ReactNode][]
  ).flatMap(([label, value, show]) => (value === null ? [] : [[label, show(value)]]));

  return (
    <>
      <Pills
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
      {moved.length > 0 && (
        <dl className="stats">
          {moved.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="grid two">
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
      </div>
      {currency && (
        <CurrencyCard
          key={currency.id}
          id={currency.id}
          name={currency.name}
          range={range}
          picker={
            <select
              aria-label="Currency"
              value={currency.id}
              onChange={(e) => {
                localStorage.setItem(CURRENCY_KEY, e.target.value);
                setStored(Number(e.target.value));
              }}
            >
              {history.currencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          }
        />
      )}
      {missed && (
        <p className="muted">
          Paler lines cross days with no reading. Mistlog can only save a day's numbers while it's running.
        </p>
      )}
      <DayTable days={days} />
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
  aside,
}: {
  title: string;
  label?: string;
  points: Point[];
  tone: "gold" | "red" | "blue";
  coins?: boolean;
  empty: string;
  aside?: ReactNode;
}) {
  const latest = points.at(-1);
  return (
    <Card title={title} aside={aside}>
      {latest ? (
        <>
          <p className="chart-now">{coins ? <Coins copper={latest.value} /> : number(latest.value)}</p>
          {points.length > 1 ? (
            <LineChart
              label={label}
              points={points}
              tone={tone}
              unit={coins ? GOLD : 1}
              format={(value) => (coins ? <Coins copper={value} /> : number(value))}
              formatChange={(value) => (coins ? <CoinChange value={value} /> : <Change value={value} />)}
            />
          ) : (
            <p className="muted">First reading saved {dayLabel(latest.day)}. The line starts with the next day's.</p>
          )}
        </>
      ) : (
        <p className="muted">{empty}</p>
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
          aside={picker}
        />
      )}
    </Loaded>
  );
}

const cell = (value: number | null, show: (value: number) => ReactNode = number) =>
  value === null ? "No reading" : show(value);

const DayTable = ({ days }: { days: ProgressDay[] }) => (
  <details className="day-table">
    <summary>Show the numbers as a table</summary>
    <div>
      <table>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Gold</th>
            <th scope="col">Achievement points</th>
            <th scope="col">Mastery points</th>
            <th scope="col">WvW rank</th>
          </tr>
        </thead>
        <tbody>
          {days.toReversed().map((day) => (
            <tr key={day.day}>
              <th scope="row">{dayLabel(day.day, true)}</th>
              <td>
                {cell(day.coins, (value) => (
                  <Coins copper={value} />
                ))}
              </td>
              <td>{cell(day.points)}</td>
              <td>{cell(day.masteryPoints)}</td>
              <td>{cell(day.wvwRank)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </details>
);
