import { listIds } from "../gw2/gamedata.js";
import type { Snapshots } from "../gw2/sync.js";
import type { SnapshotKind, Vault } from "../gw2/types.js";
import { lastDailyReset, lastWeeklyReset, nextDailyReset, nextWeeklyReset } from "../lib/time.js";

export const dailyKinds: SnapshotKind[] = [
  "account",
  "vaultDaily",
  "vaultWeekly",
  "vaultSpecial",
  "mapChests",
  "worldBosses",
  "dailyCrafting",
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

export function vaultView(vault: Vault | undefined, current: boolean) {
  if (!vault) return null;
  return {
    // After a reset the API keeps answering with the old list until the player logs in to the game.
    current,
    done: vault.meta_progress_current ?? null,
    needed: vault.meta_progress_complete ?? null,
    bonus: vault.meta_reward_astral ?? null,
    bonusClaimed: vault.meta_reward_claimed ?? false,
    objectives: vault.objectives.map((o) => ({
      id: o.id,
      title: o.title,
      track: o.track,
      acclaim: o.acclaim,
      current: Math.min(o.progress_current, o.progress_complete),
      max: o.progress_complete,
      claimed: o.claimed,
    })),
  };
}

/** How far along the daily or weekly Wizard's Vault bonus is. After a reset, everything is still to do. */
export function vaultProgress(snapshots: Snapshots, kind: "daily" | "weekly", now = Date.now()) {
  const [name, reset] =
    kind === "daily"
      ? (["vaultDaily", lastDailyReset(now)] as const)
      : (["vaultWeekly", lastWeeklyReset(now)] as const);
  const vault = snapshots.get(name);
  const needed = vault?.meta_progress_complete;
  if (!needed) return null;
  const lastPlayed = Date.parse(snapshots.get("account")?.last_modified ?? "") || Infinity;
  const current = snapshots.fetchedAt(name) >= reset && lastPlayed >= reset;
  const done = current ? Math.min(vault.meta_progress_current ?? 0, needed) : 0;
  return { done, needed, finished: done >= needed };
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
  };
}
