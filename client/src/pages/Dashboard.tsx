import { useState } from "react";
import { Link } from "react-router-dom";
import { BirthdayTeaser } from "../components/birthdays";
import { ChecklistItems, VaultCard } from "../components/dailies";
import { EventRow } from "../components/events";
import { PlanTeaser } from "../components/plan";
import { SessionSummary, sessionTime } from "../components/sessions";
import { Bar, Card, CurrencyRow, Icon, Loaded, Notice, PageTitle, Pills, useNow } from "../components/ui";
import { useEvents, usePlayerData, useSelected } from "../lib/api";
import { date, hours, number } from "../lib/format";
import { comingUp } from "../lib/timer";
import type { Dailies, Overview, PlaySession } from "../lib/types";

export function Dashboard() {
  const { user, account } = useSelected();
  const overview = usePlayerData<Overview>("/overview");
  return (
    <>
      <PageTitle note={account.name}>{`Welcome back, ${user.displayName}`}</PageTitle>
      <Loaded query={overview}>
        {({ problem, stats, dailies, near, wallet, characters }) => (
          <>
            {problem && <Notice>{problem}</Notice>}
            <Stats stats={stats} />
            {/* Each column stacks on its own, so a long card never pushes down its neighbours. */}
            <div className="dashboard">
              <div className="dashboard-columns">
                <div className="stack">
                  <PlanTeaser />
                  <NextEvents />
                  <Card title="Almost there" aside={<Link to="/achievements/near">More like this</Link>}>
                    {near.length ? (
                      <ul className="near">
                        {near.map((a) => (
                          <li key={a.id}>
                            <Icon src={a.icon} name={a.name} size={36} />
                            <div>
                              <strong>{a.name}</strong>
                              <Bar value={a.current} max={a.max} label={a.name} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">No achievements in progress.</p>
                    )}
                  </Card>
                </div>
                <div className="stack">
                  <VaultCard vault={dailies.vault} />
                  <Card title="Characters" aside={<Link to="/characters">All characters</Link>}>
                    <ul className="roster">
                      {characters.slice(0, 6).map((c) => (
                        <li key={c.name}>
                          <Link to={`/characters/${encodeURIComponent(c.name)}`}>
                            <Icon src={c.icon} name={c.name} size={40} />
                            <span>
                              <strong>{c.name}</strong>
                              <small>
                                Level {c.level} {c.specialization ?? c.profession}
                              </small>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {!characters.length && <p className="muted">No characters to show.</p>}
                  </Card>
                  <BirthdayTeaser characters={characters} />
                  <LastSession />
                </div>
                <div className="stack">
                  <TodaysChecklist dailies={dailies} />
                  <Card title="Wallet" aside={<Link to="/wallet">All currencies</Link>}>
                    {wallet?.length ? (
                      <ul className="currencies">
                        {wallet.map((c) => (
                          <CurrencyRow key={c.id} currency={c} />
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">No currencies to show.</p>
                    )}
                  </Card>
                </div>
              </div>
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

function Stats({ stats }: { stats: Overview["stats"] }) {
  const rows: [string, string | null, string?][] = [
    ["Achievement points", stats.achievementPoints === null ? null : number(stats.achievementPoints)],
    ["Mastery points", stats.masteryPoints === null ? null : number(stats.masteryPoints)],
    ["Fractal level", stats.fractalLevel === null ? null : number(stats.fractalLevel)],
    ["WvW rank", stats.wvwRank === null ? null : number(stats.wvwRank)],
    [
      "Time played",
      stats.age === null ? null : hours(stats.age),
      stats.created ? `since ${date(stats.created)}` : undefined,
    ],
  ];
  return (
    <dl className="stats">
      {rows
        .filter(([, value]) => value !== null)
        .map(([label, value, note]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value}
              {note && <small>{note}</small>}
            </dd>
          </div>
        ))}
    </dl>
  );
}

function NextEvents() {
  const now = useNow();
  const { data } = useEvents();
  const tracked = data?.events.filter((event) => data.tracked.includes(event.id)) ?? [];
  const source = tracked.length ? tracked : (data?.events.filter((event) => event.group === "World bosses") ?? []);
  return (
    <Card
      title={tracked.length ? "Your next events" : "Next world bosses"}
      aside={<Link to="/events">Event timer</Link>}
    >
      {comingUp(source, now, 86_400_000)
        .slice(0, 5)
        .map((run) => (
          <EventRow key={`${run.event.id}${run.start}`} run={run} now={now} />
        ))}
      {!tracked.length && <p className="muted">Star events in the timer to see them here.</p>}
    </Card>
  );
}

function LastSession() {
  const latest = usePlayerData<{ sessions: PlaySession[] }>("/sessions?limit=1").data?.sessions[0];
  if (!latest) return null;
  return (
    <Card title="Last session" aside={<Link to="/progress">What you earned</Link>}>
      <SessionSummary session={latest} />
      <p className="muted">{sessionTime(latest)}</p>
    </Card>
  );
}

type List = "worldBosses" | "mapChests";

function TodaysChecklist({ dailies }: { dailies: Dailies }) {
  const lists = (
    [
      ["worldBosses", "World bosses"],
      ["mapChests", "Map chests"],
    ] as [List, string][]
  ).filter(([key]) => dailies[key]);
  const [chosen, setChosen] = useState<List>("worldBosses");
  const list = lists.some(([key]) => key === chosen) ? chosen : lists[0]?.[0];
  const items = list && dailies[list];
  return (
    <Card title="Today's checklist" aside={<Link to="/dailies">All dailies</Link>}>
      {items ? (
        <>
          <Pills
            label="Checklist"
            value={list}
            onChange={setChosen}
            options={lists.map(([key, title]) => [
              key,
              `${title} ${dailies[key]!.filter((item) => item.done).length}/${dailies[key]!.length}`,
            ])}
          />
          <ChecklistItems items={items} />
        </>
      ) : (
        <p className="muted">Nothing to show. This needs a key with the progression permission.</p>
      )}
    </Card>
  );
}
