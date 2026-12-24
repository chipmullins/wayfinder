import { Link } from "react-router-dom";
import { VaultList } from "../components/dailies";
import { Frequenter, doneCount } from "../components/instances";
import { Bar, Card, Loaded, Notice, PageTitle, useNow } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { roughly } from "../lib/format";
import type { Weeklies as WeekliesData } from "../lib/types";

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
          <div className="grid two">
            <div className="stack">
              <RaidSummary raids={data.raids} />
              <DungeonSummary dungeons={data.dungeons} />
            </div>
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

const Details = () => <Link to="/raids-dungeons">Details</Link>;

function RaidSummary({ raids }: { raids: WeekliesData["raids"] }) {
  return (
    <Card title="Raids this week" aside={<Details />}>
      {raids?.length ? (
        <ul className="wing-bars">
          {raids.map(({ id, name, encounters }) => (
            <li key={id}>
              {name}
              <Bar value={doneCount(encounters)} max={encounters.length} label={name} tone="green" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing to show. This needs a key with the progression permission.</p>
      )}
    </Card>
  );
}

function DungeonSummary({ dungeons: { list, frequenter } }: { dungeons: WeekliesData["dungeons"] }) {
  const runs = list.flatMap((dungeon) => dungeon.paths.flatMap((path) => path.done.filter(Boolean))).length;
  return (
    <Card title="Dungeons this week" aside={<Details />}>
      <p>
        {runs ? `${runs} ${runs === 1 ? "path" : "paths"} finished since Monday.` : "No paths finished since Monday."}
      </p>
      {frequenter && <Frequenter progress={frequenter} />}
    </Card>
  );
}
