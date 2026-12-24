import { useMemo } from "react";
import { clock } from "@shared/format";
import type { Step } from "@shared/plan";
import type { Achievement, Dailies } from "@shared/types";
import { useEvents, usePlayerData } from "./api";

type AchievementList = { achievements: Achievement[] };

/** Everything the planner needs, or the request that failed. */
export function usePlanData() {
  const events = useEvents();
  const dailies = usePlayerData<Dailies & { problem: string | null }>("/dailies");
  const near = usePlayerData<AchievementList>("/achievements/near");
  const tracked = usePlayerData<AchievementList>("/achievements/tracked");
  const failed = [events, dailies, near, tracked].find((query) => query.isError && !query.data);
  const data = useMemo(() => {
    if (!events.data || !dailies.data || !near.data || !tracked.data) return null;
    const starred = new Set(tracked.data.achievements.map((a) => a.id));
    return {
      events: events.data.events,
      tracked: events.data.tracked,
      dailies: dailies.data,
      problem: dailies.data.problem,
      achievements: [...tracked.data.achievements, ...near.data.achievements.filter((a) => !starred.has(a.id))],
    };
  }, [events.data, dailies.data, near.data, tracked.data]);
  return { data, failed };
}

export const stepTime = (step: Step) => (step.event ? clock(step.start) : `~${step.minutes} min`);
