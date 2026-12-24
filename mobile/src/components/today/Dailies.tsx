import { roughly } from "@shared/format";
import type { Dailies } from "@shared/types";
import { usePlayerData } from "@/lib/api";
import { useNow } from "@/lib/ticker";
import { Card, Loaded, Muted, Problem } from "../ui";
import { Checklist, NEEDS_PROGRESSION, VaultCard } from "../vault";

export function DailiesView() {
  const query = usePlayerData<Dailies & { problem: string | null }>("/dailies");
  const now = useNow(30_000);
  return (
    <Loaded query={query}>
      {({ problem, vault, worldBosses, mapChests, dailyCrafting, resets }) => (
        <>
          <Problem>{problem}</Problem>
          <VaultCard vault={vault} />
          <Card title="Once a day" aside={<Muted>{`${roughly(resets.daily - now)} left`}</Muted>}>
            <Checklist title="World bosses" items={worldBosses} />
            <Checklist title="Map chests" items={mapChests} />
            <Checklist title="Time-gated crafting" items={dailyCrafting} />
            {!worldBosses && !mapChests && !dailyCrafting && <Muted>{NEEDS_PROGRESSION}</Muted>}
          </Card>
        </>
      )}
    </Loaded>
  );
}
