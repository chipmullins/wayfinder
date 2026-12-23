import { Tick, VaultList } from "../components/dailies";
import { Card, Loaded, Notice, PageTitle, WikiLink, useNow } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { roughly } from "../lib/format";
import type { Check, Weeklies as WeekliesData } from "../lib/types";

export function Weeklies() {
  const query = usePlayerData<WeekliesData>("/weeklies");
  const now = useNow(30_000);
  return (
    <Loaded query={query}>
      {(data) => (
        <>
          <PageTitle note={`Raids and the weekly Wizard's Vault reset in ${roughly(data.resets.weekly - now)}.`}>
            Weeklies
          </PageTitle>
          {data.problem && <Notice>{data.problem}</Notice>}
          <Raids raids={data.raids} />
          <div className="grid two">
            <Dungeons dungeons={data.dungeons} />
            <Card title="Weekly Wizard's Vault">
              {data.vault ? (
                <VaultList vault={data.vault} period="this week's" />
              ) : (
                <p className="muted">No objectives yet. They show up after you log in to the game and Mistlog syncs.</p>
              )}
            </Card>
          </div>
        </>
      )}
    </Loaded>
  );
}

const doneCount = (checks: Check[]) => checks.filter((check) => check.done).length;

function Raids({ raids }: { raids: WeekliesData["raids"] }) {
  const encounters = raids?.flatMap((wing) => wing.encounters) ?? [];
  return (
    <Card
      title="Raids this week"
      aside={
        encounters.length > 0 && (
          <span className="tag">
            {doneCount(encounters)} of {encounters.length} done
          </span>
        )
      }
    >
      {raids?.length ? (
        <>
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

function Dungeons({ dungeons: { days, list } }: { dungeons: WeekliesData["dungeons"] }) {
  const missed = days.some((day) => !day.known && !day.today && day.day < Date.now());
  return (
    <Card title="Dungeon paths by day">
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
          {list.map((dungeon) => (
            <tbody key={dungeon.id}>
              <tr>
                <th scope="rowgroup" colSpan={8}>
                  {dungeon.name} <WikiLink title={dungeon.name} />
                </th>
              </tr>
              {dungeon.paths.map((path) => (
                <tr key={path.id}>
                  <th scope="row">{path.name}</th>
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
      <p className="muted">
        Days start at the daily reset, 00:00 UTC.
        {missed &&
          " A dash means Mistlog didn't check that day. The GW2 API only shows today's paths, so earlier ones can't be filled in."}
      </p>
    </Card>
  );
}
