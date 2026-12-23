import { describe, expect, it } from "vitest";
import { countsToward, makePlan, type PlanInput } from "./plan";
import type { Achievement, GameEvent, Objective, Vault } from "./types";

const at = (h: number, m = 0) => Date.UTC(2026, 11, 22, h, m);
const objective = (
  id: number,
  title: string,
  current: number,
  max: number,
  extra: Partial<Objective> = {},
): Objective => ({ id, title, track: "PvE", acclaim: 10, current, max, claimed: false, ...extra });
const vault = (objectives: Objective[], current = true): Vault => ({
  current,
  done: 0,
  needed: 4,
  bonus: 20,
  bonusClaimed: false,
  objectives,
});
const boss = (id: string, minute: number, extra: Partial<GameEvent> = {}): GameEvent => ({
  id,
  name: id,
  map: "Sparkfly Fen",
  group: "World bosses",
  starts: [minute],
  minutes: 15,
  wiki: id,
  worldBoss: id,
  ...extra,
});
const achievement = (id: number, current: number, tracked = false) =>
  ({ id, name: `a${id}`, status: "progress", current, max: 100, tracked }) as Achievement;

const input = (change: Partial<PlanInput> = {}): PlanInput => ({
  now: at(5),
  minutes: 60,
  tracked: [],
  pvp: false,
  wvw: false,
  skipped: new Set(),
  achievements: [],
  events: [boss("teq", 330), boss("claw", 335), boss("late", 420)],
  dailies: {
    resets: { daily: 0, weekly: 0 },
    vault: { daily: null, weekly: null, special: null },
    mapChests: null,
    dailyCrafting: null,
    worldBosses: ["teq", "claw", "late"].map((id) => ({ id, name: id, done: false })),
  },
  ...change,
});
const withVault = (daily: Vault, weekly: Vault | null = null) => ({
  ...input().dailies,
  vault: { daily, weekly, special: null },
});
const ids = (plan: PlanInput) => makePlan(plan).map((step) => step.id);

describe("play plan", () => {
  it("picks events that fit, one at a time, and prefers starred ones", () => {
    expect(ids(input())).toEqual(["event:teq"]);
    expect(ids(input({ tracked: ["claw"] }))).toEqual(["event:claw"]);
    expect(ids(input({ minutes: 15 }))).toEqual([]);
  });
  it("leaves out bosses done today, even when starred, and skipped ones", () => {
    const dailies = {
      ...input().dailies,
      worldBosses: [
        { id: "teq", name: "teq", done: true },
        { id: "claw", name: "claw", done: false },
      ],
    };
    expect(ids(input({ dailies, tracked: ["teq"] }))).toEqual(["event:claw"]);
    expect(ids(input({ skipped: new Set(["event:teq", "event:claw"]) }))).toEqual([]);
  });
  it("fills the gaps, never overlaps and never runs over", () => {
    const steps = makePlan(
      input({
        minutes: 120,
        achievements: Array.from({ length: 20 }, (_, i) => achievement(i, 90)),
        dailies: withVault(vault([objective(1, "Gather 15 Items", 0, 15)])),
      }),
    );
    expect(steps[0]!.id).toBe("vault:Daily:1");
    steps
      .slice(1)
      .forEach((step, i) => expect(step.start).toBeGreaterThanOrEqual(steps[i]!.start + steps[i]!.minutes * 60_000));
    const last = steps.at(-1)!;
    expect(last.start + last.minutes * 60_000).toBeLessThanOrEqual(at(7));
    expect(steps.filter((step) => step.event).length).toBe(1);
    expect(steps.length).toBeGreaterThan(4);
  });
  it("shortens open-ended work to fit a gap, but not to a few minutes", () => {
    const achievements = [achievement(1, 90), achievement(2, 80)];
    expect(makePlan(input({ events: [], minutes: 25, achievements })).map((step) => step.minutes)).toEqual([15, 10]);
    expect(makePlan(input({ events: [], minutes: 19, achievements })).map((step) => step.minutes)).toEqual([15]);
  });
  it("doesn't repeat an objective that a chosen event covers", () => {
    const dailies = withVault(vault([objective(1, "Complete 3 Events", 0, 3), objective(2, "Defeat 20 Foes", 0, 20)]));
    const steps = makePlan(input({ dailies }));
    expect(steps.map((step) => step.id)).toEqual(["vault:Daily:2", "event:teq"]);
    expect(steps[1]!.why).toContain("Complete 3 Events");
  });
  it("leaves out PvP and WvW unless asked", () => {
    const dailies = withVault(vault([objective(1, "Win a Match", 0, 1, { track: "PvP" })]));
    expect(ids(input({ dailies, events: [] }))).toEqual([]);
    expect(ids(input({ dailies, events: [], pvp: true }))).toEqual(["vault:Daily:1"]);
  });
  it("ignores a vault list from before the reset, and reminds you to claim", () => {
    const list = [objective(1, "Log In", 1, 1), objective(2, "Defeat 20 Foes", 0, 20)];
    expect(ids(input({ events: [], dailies: withVault(vault(list, false)) }))).toEqual([]);
    expect(ids(input({ events: [], dailies: withVault(vault(list)) }))).toEqual(["claim", "vault:Daily:2"]);
  });
  it("only suggests weeklies that are half done", () => {
    const weekly = vault([objective(1, "Complete 5 Fractals", 3, 5), objective(2, "Defeat 50 Veterans", 5, 50)]);
    expect(ids(input({ events: [], dailies: withVault(vault([]), weekly) }))).toEqual(["vault:Weekly:1"]);
  });
  it("reads the vault's wording", () => {
    const teq = boss("teq", 0);
    const meta = boss("meta", 0, { group: "Heart of Thorns", map: "Auric Basin", mapChest: "x" });
    const counts = (title: string, event: GameEvent) => countsToward(objective(1, title, 0, 1), event);
    expect(counts("Defeat Tequatl the Sunless or Complete Events in Sparkfly Fen", teq)).toBe(true);
    expect(counts("Defeat Tequatl the Sunless or Complete Events in Sparkfly Fen", meta)).toBe(false);
    expect(counts("Complete a Meta-Event or Events in Janthir or Events in Orr", meta)).toBe(true);
    expect(counts("Complete a Meta-Event or Events in Janthir or Events in Orr", teq)).toBe(false);
    expect(counts("Defeat 50 Veteran-Rank Enemies", teq)).toBe(false);
  });
});
