import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useEvents, usePlayerData } from "../lib/api";
import { clock } from "../lib/format";
import { makePlan, type Step } from "../lib/plan";
import type { Achievement, Dailies } from "../lib/types";
import { Loading } from "./Logo";
import { Card, Notice, useNow } from "./ui";

type AchievementList = { achievements: Achievement[] };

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

const NONE: ReadonlySet<string> = new Set();

export const stepTime = (step: Step) => (step.event ? clock(step.start) : `~${step.minutes} min`);

export function PlanTeaser() {
  const { data, failed } = usePlanData();
  const now = useNow(60_000);
  const steps = useMemo(
    () => data && makePlan({ ...data, now, minutes: 30, pvp: false, wvw: false, skipped: NONE }).slice(0, 3),
    [data, now],
  );
  return (
    <Card title="Got half an hour?" aside={<Link to="/plan">Plan my time</Link>}>
      {!steps ? (
        failed ? (
          <Notice tone="error">{failed.error!.message}</Notice>
        ) : (
          <Loading />
        )
      ) : steps.length ? (
        <ol className="teaser">
          {steps.map((step) => (
            <li key={step.id}>
              <b>{stepTime(step)}</b>
              <span>
                <strong>{step.title}</strong>
                <small>{step.why}</small>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">Nothing left that fits. Enjoy the view.</p>
      )}
    </Card>
  );
}
