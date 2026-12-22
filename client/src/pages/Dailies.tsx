import { Checklist, VaultCard } from "../components/dailies";
import { Card, Loaded, Notice, PageTitle, useNow } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { roughly } from "../lib/format";
import type { Dailies } from "../lib/types";

export function DailiesPage() {
  const query = usePlayerData<Dailies & { problem: string | null }>("/dailies");
  const now = useNow(30_000);
  return (
    <Loaded query={query}>
      {(data) => (
        <>
          <PageTitle note={`Daily reset in ${roughly(data.resets.daily - now)}. Weekly reset in ${roughly(data.resets.weekly - now)}.`}>Dailies</PageTitle>
          {data.problem && <Notice>{data.problem}</Notice>}
          <div className="grid two">
            <VaultCard vault={data.vault} />
            <Card title="Once a day">
              <Checklist title="World bosses" items={data.worldBosses} />
              <Checklist title="Map chests" items={data.mapChests} />
              <Checklist title="Time-gated crafting" items={data.dailyCrafting} />
            </Card>
            <Card title="Dungeon paths today">{data.dungeonPaths.length ? <ul className="tags">{data.dungeonPaths.map((name) => <li key={name}>{name}</li>)}</ul> : <p className="muted">None finished yet.</p>}</Card>
            <Card title="Raid encounters this week">{data.raidWins.length ? <ul className="tags">{data.raidWins.map((name) => <li key={name}>{name}</li>)}</ul> : <p className="muted">None finished yet.</p>}</Card>
          </div>
        </>
      )}
    </Loaded>
  );
}
