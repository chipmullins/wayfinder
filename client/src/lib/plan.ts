import { occurrences } from "./timer";
import type { Achievement, Check, Dailies, GameEvent, Objective } from "./types";

const MINUTE = 60_000;
/** Time to load into the map before an event starts. */
const TRAVEL = 2 * MINUTE;
/** An event may run this far past the time you have. */
const GRACE = 5 * MINUTE;

export const PLAN_LENGTHS = [15, 30, 60, 120] as const;
export type PlanLength = (typeof PLAN_LENGTHS)[number];

export interface PlanInput {
  now: number;
  minutes: number;
  events: GameEvent[];
  tracked: string[];
  dailies: Dailies;
  achievements: Achievement[];
  pvp: boolean;
  wvw: boolean;
  skipped: ReadonlySet<string>;
}

export interface Step {
  id: string;
  kind: "event" | "claim" | "vault" | "crafting" | "achievement";
  title: string;
  why: string;
  start: number;
  minutes: number;
  /** Only events have to start on time. */
  event?: GameEvent;
  progress?: { current: number; max: number };
  wiki?: string;
}
/** `least` marks open-ended tasks, which shrink to fit a shorter gap. */
type Task = Omit<Step, "start"> & { least?: number };

const isOpen = (objective: Objective) => objective.current < objective.max;
const notDone = (checks: Check[] | null, id: string | undefined) =>
  Boolean(id && checks?.some((check) => check.id === id && !check.done));
const isDone = (checks: Check[] | null, id: string | undefined) =>
  Boolean(id && checks?.some((check) => check.id === id && check.done));

/** Whether an objective is sure to count this event, going by the wording the Wizard's Vault uses. */
export function countsToward({ title }: Objective, event: GameEvent): boolean {
  if (/^Complete \d+ Events?$/i.test(title)) return true;
  // "Defeat Tequatl the Sunless or Complete Events in Sparkfly Fen"
  if (/^Defeat /i.test(title)) return title.toLowerCase().endsWith(`events in ${event.map.toLowerCase()}`);
  if (/^Complete a Meta-Event\b/i.test(title)) return Boolean(event.mapChest) && event.group !== "Public instances";
  return /^Complete a Convergence\b/i.test(title) && event.id.startsWith("convergence-");
}

function scoreEvent(event: GameEvent, { tracked, dailies }: PlanInput, objectives: Objective[]) {
  if (isDone(dailies.worldBosses, event.worldBoss) || isDone(dailies.mapChests, event.mapChest)) return null;
  const goal = objectives.find((objective) => countsToward(objective, event));
  const starred = tracked.includes(event.id);
  const boss = notDone(dailies.worldBosses, event.worldBoss);
  const chest = notDone(dailies.mapChests, event.mapChest);
  if (!starred && !boss && !chest) return null;
  const reasons = [
    starred && "You starred this",
    (boss || chest) && "Not done today",
    goal && `Counts toward “${goal.title}”`,
  ].filter(Boolean);
  return { score: (starred ? 4 : 0) + (goal ? 2 : 0) + (boss || chest ? 1 : 0), why: reasons.join(". ") };
}

function pickEvents(input: PlanInput, objectives: Objective[]): Step[] {
  const end = input.now + input.minutes * MINUTE;
  const candidates = occurrences(input.events, input.now, end)
    .filter(
      (run) => run.start >= input.now + TRAVEL && run.end <= end + GRACE && !input.skipped.has(`event:${run.event.id}`),
    )
    .flatMap((run) => {
      const rated = scoreEvent(run.event, input, objectives);
      return rated ? [{ ...run, ...rated }] : [];
    })
    .sort((a, b) => b.score - a.score || a.start - b.start);

  // About one event per half hour, which leaves room for everything else.
  const most = Math.ceil(input.minutes / 30);
  const picked: typeof candidates = [];
  for (const run of candidates) {
    if (picked.length === most) break;
    const clashes = picked.some(
      (other) =>
        (run.start < other.end + TRAVEL && other.start < run.end + TRAVEL) ||
        other.event.id === run.event.id ||
        // The same chest twice isn't worth it.
        Boolean(run.event.mapChest && run.event.mapChest === other.event.mapChest),
    );
    if (!clashes) picked.push(run);
  }
  return picked
    .sort((a, b) => a.start - b.start)
    .map(({ event, start, end, why }) => ({
      id: `event:${event.id}`,
      kind: "event",
      title: event.name,
      why,
      start,
      minutes: (end - start) / MINUTE,
      event,
      wiki: event.wiki,
    }));
}

/** A rough guess: a fresh objective takes 10 minutes, or 15 against other players, and less when it's part done. */
const objectiveMinutes = (o: Objective, fresh: number) => Math.max(3, Math.ceil(fresh * (1 - o.current / o.max)));

function otherTasks(input: PlanInput, events: Step[]): Task[] {
  const { dailies, pvp, wvw, achievements } = input;
  const { daily, weekly } = dailies.vault;
  const allowed = (o: Objective) => (o.track !== "PvP" || pvp) && (o.track !== "WvW" || wvw);
  // Objectives the chosen events already take care of don't need their own step.
  const covered = (o: Objective) => events.some((step) => countsToward(o, step.event!));
  const tasks: Task[] = [];

  const ready = [daily, weekly].flatMap((vault) =>
    vault?.current ? vault.objectives.filter((o) => !isOpen(o) && !o.claimed) : [],
  );
  if (ready.length) {
    const acclaim = ready.reduce((sum, o) => sum + o.acclaim, 0);
    tasks.push({
      id: "claim",
      kind: "claim",
      minutes: 1,
      title: `Claim ${ready.length} finished ${ready.length === 1 ? "objective" : "objectives"}`,
      why: `${acclaim} Astral Acclaim is waiting in the Wizard's Vault`,
    });
  }
  const vaultTasks = (vault: typeof daily, period: string, fresh: number, wanted: (o: Objective) => boolean) =>
    !vault?.current
      ? []
      : vault.objectives
          .filter((o) => isOpen(o) && allowed(o) && !covered(o) && wanted(o))
          .sort((a, b) => b.current / b.max - a.current / a.max)
          .map((o): Task => ({
            id: `vault:${period}:${o.id}`,
            kind: "vault",
            title: o.title,
            minutes: objectiveMinutes(o, fresh * (o.track === "PvE" ? 1 : 1.5)),
            why: `${period} Wizard's Vault, ${o.acclaim} Astral Acclaim`,
            progress: { current: o.current, max: o.max },
          }));

  tasks.push(...vaultTasks(daily, "Daily", 10, () => true));
  // Weeklies take far longer, so only suggest the ones that are at least half done.
  tasks.push(...vaultTasks(weekly, "Weekly", 40, (o) => o.current / o.max >= 0.5));
  const crafting = (dailies.dailyCrafting ?? []).filter((check) => !check.done);
  if (crafting.length) {
    tasks.push({
      id: "crafting",
      kind: "crafting",
      minutes: 3,
      title: "Craft your time-gated materials",
      why: `Once a day each: ${crafting.map((check) => check.name).join(", ")}`,
    });
  }
  tasks.push(
    ...achievements
      .filter((a) => a.status === "progress" && a.max > 0)
      .map((a): Task => ({
        id: `achievement:${a.id}`,
        kind: "achievement",
        title: a.name,
        minutes: 15,
        least: 5,
        why: a.tracked ? "You're tracking this achievement" : `${Math.floor((a.current / a.max) * 100)}% done`,
        progress: { current: a.current, max: a.max },
        wiki: a.name,
      })),
  );
  return tasks.filter((task) => !input.skipped.has(task.id));
}

/** Places events at their fixed times, then fills the gaps with the best tasks that fit. */
export function makePlan(input: PlanInput): Step[] {
  const goals = [input.dailies.vault.daily, input.dailies.vault.weekly].flatMap((vault) =>
    vault?.current ? vault.objectives.filter(isOpen) : [],
  );
  const events = pickEvents(input, goals);
  const waiting = otherTasks(input, events);
  const steps: Step[] = [];
  let cursor = input.now;
  const fillUntil = (limit: number) => {
    for (let i = 0; i < waiting.length;) {
      const task = waiting[i]!;
      const free = Math.floor((limit - cursor) / MINUTE);
      const minutes = Math.min(task.minutes, Math.max(free, task.least ?? task.minutes));
      if (minutes <= free) {
        const { least: _, ...step } = task;
        steps.push({ ...step, minutes, start: cursor });
        cursor += minutes * MINUTE;
        waiting.splice(i, 1);
      } else i++;
    }
  };
  for (const event of events) {
    fillUntil(event.start - TRAVEL);
    steps.push(event);
    cursor = event.start + event.minutes * MINUTE;
  }
  fillUntil(input.now + input.minutes * MINUTE);
  return steps;
}
