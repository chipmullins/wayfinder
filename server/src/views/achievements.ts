import { lookup, lookupAll } from "../gw2/gamedata.js";
import { iconUrl } from "../gw2/icons.js";
import type { Snapshots } from "../gw2/sync.js";
import type { Achievement, AchievementProgress } from "../gw2/types.js";
import { plainText } from "./details.js";

export interface AchievementView {
  id: number;
  name: string;
  description: string;
  requirement: string;
  icon: string | null;
  points: number;
  earned: number;
  current: number;
  max: number;
  status: "done" | "progress" | "todo" | "locked";
  repeatable: boolean;
  steps: { text: string; done: boolean }[];
  tracked: boolean;
}

type Step = NonNullable<Achievement["bits"]>[number];
type StepNames = (step: Step) => string;
const noNames: StepNames = () => "";

/** Collections list their steps as ids of items, skins or minis, so those need looking up. */
async function stepNames(achievements: Iterable<Achievement>): Promise<StepNames> {
  const steps = [...achievements].flatMap((achievement) => achievement.bits ?? []).filter((step) => !step.text);
  const ids = (type: string) => steps.flatMap((step) => (step.type === type && step.id ? [step.id] : []));
  const [items, skins, minis] = await Promise.all([
    lookup("items", ids("Item")),
    lookup("skins", ids("Skin")),
    lookup("minis", ids("Minipet")),
  ]);
  const sources: Record<string, Map<string, { name: string }>> = { Item: items, Skin: skins, Minipet: minis };
  return (step) => sources[step.type]?.get(String(step.id))?.name ?? "";
}

export function earnedPoints(achievement: Achievement, progress: AchievementProgress | undefined): number {
  if (!progress) return 0;
  const perRun = achievement.tiers.reduce((sum, tier) => sum + tier.points, 0);
  const current = progress.current ?? 0;
  const thisRun = progress.done
    ? perRun
    : achievement.tiers.reduce((sum, tier) => sum + (current >= tier.count ? tier.points : 0), 0);
  const total = thisRun + (progress.repeated ?? 0) * perRun;
  const cap = achievement.point_cap;
  return cap !== undefined && cap >= 0 ? Math.min(total, cap) : total;
}

export function achievementView(
  achievement: Achievement,
  progress: AchievementProgress | undefined,
  tracked: Set<number>,
  names: StepNames = noNames,
): AchievementView {
  const goal = progress?.max ?? achievement.tiers.at(-1)?.count ?? 1;
  const done = progress?.done ?? false;
  const current = done ? goal : Math.min(progress?.current ?? 0, goal);
  const locked = achievement.flags.includes("RequiresUnlock") && !done && !progress?.unlocked;
  const reached = new Set(progress?.bits ?? []);
  const repeatable = achievement.flags.includes("Repeatable");
  const cap = achievement.point_cap ?? 0;
  return {
    id: achievement.id,
    name: achievement.name,
    description: plainText(achievement.description),
    requirement: plainText(locked ? achievement.locked_text || achievement.requirement : achievement.requirement),
    icon: iconUrl(achievement.icon),
    points: repeatable && cap > 0 ? cap : achievement.tiers.reduce((sum, tier) => sum + tier.points, 0),
    earned: earnedPoints(achievement, progress),
    current,
    max: goal,
    status: done ? "done" : locked ? "locked" : current > 0 || reached.size ? "progress" : "todo",
    repeatable,
    steps: (achievement.bits ?? [])
      .map((bit, i) => ({ text: plainText(bit.text) || names(bit), done: done || reached.has(i) }))
      .filter((step) => step.text),
    tracked: tracked.has(achievement.id),
  };
}

const progressMap = (snapshots: Snapshots) =>
  new Map((snapshots.get("achievements") ?? []).map((entry) => [entry.id, entry]));

export async function achievementPoints(snapshots: Snapshots): Promise<number | null> {
  const progress = snapshots.get("achievements");
  const account = snapshots.get("account");
  if (!progress || !account) return null;
  const known = await lookup(
    "achievements",
    progress.map((entry) => entry.id),
  );
  // Showing a wrong total is worse than showing none.
  if (progress.length && known.size === 0) return null;
  let total = (account.daily_ap ?? 0) + (account.monthly_ap ?? 0);
  for (const entry of progress) {
    const achievement = known.get(String(entry.id));
    if (achievement) total += earnedPoints(achievement, entry);
  }
  return total;
}

export async function almostDone(
  snapshots: Snapshots,
  tracked: Set<number>,
  limit: number,
): Promise<AchievementView[]> {
  const candidates = (snapshots.get("achievements") ?? [])
    .filter((entry) => !entry.done && (entry.current ?? 0) > 0 && (entry.max ?? 0) > 1)
    .map((entry) => ({ entry, share: entry.current! / entry.max! }))
    .filter(({ share }) => share < 1)
    .sort((a, b) => b.share - a.share)
    .slice(0, limit * 5);
  const known = await lookup(
    "achievements",
    candidates.map(({ entry }) => entry.id),
  );
  return candidates
    .flatMap(({ entry }) => {
      const achievement = known.get(String(entry.id));
      return achievement?.name ? [achievementView(achievement, entry, tracked)] : [];
    })
    .filter((view) => view.points > 0 && !view.repeatable)
    .slice(0, limit);
}

const idsOf = (achievements: (number | { id: number })[]) =>
  achievements.map((entry) => (typeof entry === "number" ? entry : entry.id));

export async function achievementGroups(snapshots: Snapshots) {
  const [groups, categories] = await Promise.all([
    lookupAll("achievements/groups"),
    lookupAll("achievements/categories"),
  ]);
  const progress = progressMap(snapshots);
  const byId = new Map(categories.map((category) => [category.id, category]));
  return groups
    .sort((a, b) => a.order - b.order)
    .map((group) => ({
      id: group.id,
      name: group.name,
      categories: group.categories
        .flatMap((id) => byId.get(id) ?? [])
        .filter((category) => category.achievements.length)
        .sort((a, b) => a.order - b.order)
        .map((category) => {
          const ids = idsOf(category.achievements);
          return {
            id: category.id,
            name: category.name,
            icon: iconUrl(category.icon),
            total: ids.length,
            done: ids.filter((id) => progress.get(id)?.done).length,
          };
        }),
    }))
    .filter((group) => group.categories.length);
}

export async function achievementCategory(snapshots: Snapshots, categoryId: number, tracked: Set<number>) {
  const category = (await lookup("achievements/categories", [categoryId])).get(String(categoryId));
  if (!category) return null;
  const achievements = await achievementsById(snapshots, idsOf(category.achievements), tracked);
  // Most achievements have no icon of their own and use the category's.
  for (const achievement of achievements) achievement.icon ??= iconUrl(category.icon);
  return { id: category.id, name: category.name, description: plainText(category.description), achievements };
}

export async function achievementsById(snapshots: Snapshots, ids: number[], tracked: Set<number>) {
  const known = await lookup("achievements", ids);
  const names = await stepNames(known.values());
  const progress = progressMap(snapshots);
  return ids.flatMap((id) => {
    const achievement = known.get(String(id));
    return achievement ? [achievementView(achievement, progress.get(id), tracked, names)] : [];
  });
}
