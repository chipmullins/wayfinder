import { Tick } from "../components/dailies";
import { Frequenter, doneCount } from "../components/instances";
import { Bar, Card, Loaded, Notice, PageTitle, WikiLink, useNow } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { roughly } from "../lib/format";
import type { Weeklies as WeekliesData } from "../lib/types";

export function RaidsDungeons() {
  const query = usePlayerData<WeekliesData>("/weeklies");
  const now = useNow(30_000);
  return (
    <Loaded query={query}>
      {(data) => (
        <>
          <PageTitle note={`Raids reset in ${roughly(data.resets.weekly - now)}. Dungeons reset every day.`}>
            Raids & dungeons
          </PageTitle>
          {data.problem && <Notice>{data.problem}</Notice>}
          <Raids raids={data.raids} />
          <Dungeons dungeons={data.dungeons} />
        </>
      )}
    </Loaded>
  );
}

function Raids({ raids }: { raids: WeekliesData["raids"] }) {
  const encounters = raids?.flatMap((wing) => wing.encounters) ?? [];
  return (
    <Card title="Raids this week">
      {raids?.length ? (
        <>
          <Bar value={doneCount(encounters)} max={encounters.length} label="Raid encounters done" tone="green" />
          <ul className="wings">
            {raids.map((wing) => {
              const done = doneCount(wing.encounters);
              return (
                <li key={wing.id}>
                  <h3 className={done === wing.encounters.length ? "cleared" : ""}>
                    {wing.name}
                    <span>
                      {done}/{wing.encounters.length}
                    </span>
                    <WikiLink title={wing.name} />
                  </h3>
                  <ul className="checks">
                    {wing.encounters.map((e) => (
                      <li key={e.id} className={e.done ? "done" : ""}>
                        <Tick done={e.done} />
                        {e.name}
                        <span className="sr-only">{e.done ? ", done" : ", not done"}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
          <p className="muted">
            The GW2 API doesn't report single-boss raids, the ones that used to be strike missions.
          </p>
        </>
      ) : (
        <p className="muted">Nothing to show. This needs a key with the progression permission.</p>
      )}
    </Card>
  );
}

const weekday = (day: number, style: "short" | "long") =>
  new Date(day).toLocaleDateString([], { weekday: style, timeZone: "UTC" });

function Dungeons({ dungeons: { days, list, frequenter } }: { dungeons: WeekliesData["dungeons"] }) {
  const missed = days.some((day) => !day.known && !day.today && day.day < Date.now());
  const counted = new Set(frequenter?.paths);
  const half = Math.ceil(list.length / 2);
  return (
    <Card title="Dungeons">
      {frequenter && <Frequenter progress={frequenter} />}
      <div className="grid two">
        {[list.slice(0, half), list.slice(half)].map((dungeons, i) => (
          <DungeonTable key={i} dungeons={dungeons} days={days} counted={counted} />
        ))}
      </div>
      <p className="muted">
        Days start at the daily reset, 00:00 UTC.
        {counted.size > 0 && " A ★ marks paths that already count toward your next Dungeon Frequenter reward."}
        {missed &&
          " A dash means Mistlog didn't check that day. The GW2 API only shows today's paths, so earlier ones can't be filled in."}
      </p>
    </Card>
  );
}

function DungeonTable({
  dungeons,
  days,
  counted,
}: {
  dungeons: WeekliesData["dungeons"]["list"];
  days: WeekliesData["dungeons"]["days"];
  counted: Set<string>;
}) {
  return (
    <div className="scroll-x">
      <table className="dungeons">
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Path</span>
            </th>
            {days.map(({ day, today }) => (
              <th key={day} scope="col" className={today ? "today" : ""} aria-label={weekday(day, "long")}>
                {weekday(day, "short")}
              </th>
            ))}
          </tr>
        </thead>
        {dungeons.map((dungeon) => (
          <tbody key={dungeon.id}>
            <tr>
              <th scope="rowgroup" colSpan={8}>
                {dungeon.name} <WikiLink title={dungeon.name} />
              </th>
            </tr>
            {dungeon.paths.map((path) => (
              <tr key={path.id}>
                <th scope="row">
                  {path.name}
                  {counted.has(path.id) && (
                    <span className="counted" title="Counts toward your next Dungeon Frequenter reward">
                      {" "}
                      ★<span className="sr-only"> counts toward Dungeon Frequenter</span>
                    </span>
                  )}
                </th>
                {days.map(({ day, today, known }, i) => (
                  <td key={day} className={today ? "today" : ""}>
                    {known ? (
                      <>
                        <Tick done={path.done[i]!} />
                        <span className="sr-only">{path.done[i] ? "Done" : "Not done"}</span>
                      </>
                    ) : (
                      day < Date.now() && (
                        <span className="unknown" title="Mistlog didn't check this day">
                          –<span className="sr-only">Not checked</span>
                        </span>
                      )
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}
