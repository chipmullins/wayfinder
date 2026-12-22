import { listIds } from "../gw2/gamedata.js";
import type { Snapshots } from "../gw2/sync.js";
import type { SnapshotKind, Vault } from "../gw2/types.js";
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset } from "../lib/time.js";

export const dailyKinds: SnapshotKind[] = [
  "account", "vaultDaily", "vaultWeekly", "vaultSpecial", "mapChests", "worldBosses", "dailyCrafting", "dungeons", "raids",
];

const SMALL_WORDS = new Set(["of", "the", "and", "to", "in"]);

/** "claw_of_jormag" → "Claw of Jormag" */
export function readable(id: string): string {
  return id
    .replace(/_heros_choice_chest$/, "")
    .replace(/^dragons_(stand|end)$/, "dragon's_$1")
    .split("_")
    .map((word, i) => {
      if (/^i+$/.test(word)) return word.toUpperCase();
      return i > 0 && SMALL_WORDS.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function vaultView(vault: Vault | undefined, current: boolean) {
  if (!vault) return null;
  return {
    // After a reset the API keeps answering with the old list until the player logs in to the game.
    current,
    done: vault.meta_progress_current ?? null,
    needed: vault.meta_progress_complete ?? null,
    bonus: vault.meta_reward_astral ?? null,
    bonusClaimed: vault.meta_reward_claimed ?? false,
    objectives: vault.objectives.map((o) => ({
      id: o.id, title: o.title, track: o.track, acclaim: o.acclaim,
      current: Math.min(o.progress_current, o.progress_complete), max: o.progress_complete, claimed: o.claimed,
    })),
  };
}

export async function dailies(snapshots: Snapshots) {
  const lastPlayed = Date.parse(snapshots.get("account")?.last_modified ?? "") || Infinity;
  const isCurrent = (kind: SnapshotKind, reset: number) => snapshots.fetchedAt(kind) >= reset && lastPlayed >= reset;

  const checklist = async (kind: "mapChests" | "worldBosses" | "dailyCrafting", endpoint: string) => {
    const done = snapshots.get(kind);
    if (!done) return null;
    // Kills from before the reset no longer count.
    const today = new Set(snapshots.fetchedAt(kind) >= lastDailyReset() ? done : []);
    const ids = await listIds(endpoint);
    return ids.map((id) => ({ id, name: readable(id), done: today.has(id) }));
  };

  const [mapChests, worldBosses, dailyCrafting] = await Promise.all([
    checklist("mapChests", "mapchests"),
    checklist("worldBosses", "worldbosses"),
    checklist("dailyCrafting", "dailycrafting"),
  ]);
  const dungeonPaths = snapshots.fetchedAt("dungeons") >= lastDailyReset() ? snapshots.get("dungeons") : [];
  const raidWins = snapshots.fetchedAt("raids") >= lastWeeklyReset() ? snapshots.get("raids") : [];

  return {
    resets: { daily: nextDailyReset(), weekly: nextWeeklyReset() },
    vault: {
      daily: vaultView(snapshots.get("vaultDaily"), isCurrent("vaultDaily", lastDailyReset())),
      weekly: vaultView(snapshots.get("vaultWeekly"), isCurrent("vaultWeekly", lastWeeklyReset())),
      special: vaultView(snapshots.get("vaultSpecial"), true),
    },
    mapChests,
    worldBosses,
    dailyCrafting,
    dungeonPaths: (dungeonPaths ?? []).map(readable),
    raidWins: (raidWins ?? []).map(readable),
  };
}
