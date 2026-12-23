import { useMemo, useState } from "react";
import { CopyWaypoint } from "../components/events";
import { stepTime, usePlanData } from "../components/plan";
import { Bar, Card, Notice, PageTitle, Pills, WikiLink, useNow } from "../components/ui";
import { Loading } from "../components/Watercolor";
import { serverNow } from "../lib/api";
import { clock, countdown } from "../lib/format";
import { PLAN_LENGTHS, makePlan, type PlanLength, type Step } from "../lib/plan";
import { releaseClass } from "../lib/release";

const SAVED = "wayfinder.plan";
interface Choices {
  minutes: PlanLength;
  pvp: boolean;
  wvw: boolean;
}

function readChoices(): Choices {
  const usual: Choices = { minutes: 60, pvp: false, wvw: false };
  try {
    const saved = { ...usual, ...JSON.parse(localStorage.getItem(SAVED) ?? "{}") } as Choices;
    return PLAN_LENGTHS.includes(saved.minutes) ? saved : usual;
  } catch {
    return usual;
  }
}

const LENGTH_NAMES: Record<PlanLength, string> = { 15: "15 min", 30: "30 min", 60: "1 hour", 120: "2 hours" };

export function PlanPage() {
  const { data, failed } = usePlanData();
  const [choices, setChoices] = useState(readChoices);
  // The plan keeps its start time, so steps don't move around while you follow them.
  const [madeAt, setMadeAt] = useState(serverNow);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const now = useNow();
  const choose = (change: Partial<Choices>) => {
    const next = { ...choices, ...change };
    localStorage.setItem(SAVED, JSON.stringify(next));
    setChoices(next);
    setMadeAt(serverNow());
  };
  const skip = (id: string) => {
    setSkipped(new Set(skipped).add(id));
    setMadeAt(serverNow());
  };
  const startOver = () => {
    setSkipped(new Set());
    setMadeAt(serverNow());
  };
  const steps = useMemo(
    () => data && makePlan({ ...data, ...choices, now: madeAt, skipped }),
    [data, choices, madeAt, skipped],
  );
  const logIn = data?.dailies.vault.daily?.current === false;

  return (
    <>
      <PageTitle note="Pick how long you have. Mistlog fits in events, dailies and achievements you're close to finishing.">
        What should I do now?
      </PageTitle>
      <div className="plan-tools">
        <Pills
          label="Time you have"
          value={choices.minutes}
          onChange={(minutes) => choose({ minutes })}
          options={PLAN_LENGTHS.map((length) => [length, LENGTH_NAMES[length]])}
        />
        <label className="check">
          <input type="checkbox" checked={choices.pvp} onChange={(e) => choose({ pvp: e.target.checked })} /> Include
          PvP
        </label>
        <label className="check">
          <input type="checkbox" checked={choices.wvw} onChange={(e) => choose({ wvw: e.target.checked })} /> Include
          WvW
        </label>
      </div>
      {data?.problem && <Notice>{data.problem}</Notice>}
      {logIn && (
        <Notice>
          Your Wizard's Vault list is from before the reset. Log in to the game and sync to get today's objectives into
          the plan.
        </Notice>
      )}
      {failed && !steps ? (
        <Card>
          <Notice tone="error">{failed.error!.message}</Notice>
          <button className="button" onClick={() => void failed.refetch()}>
            Try again
          </button>
        </Card>
      ) : !steps ? (
        <Loading />
      ) : (
        <Card
          title={`Your plan until ${clock(madeAt + choices.minutes * 60_000)}`}
          aside={
            <button className="button small" onClick={startOver}>
              Start over from now
            </button>
          }
        >
          {steps.length ? (
            <ol className="plan">
              {steps.map((step) => (
                <PlanStep key={step.id} step={step} now={now} onSkip={() => skip(step.id)} />
              ))}
            </ol>
          ) : (
            <p className="muted">
              Nothing left that fits. Try a longer session, or star some events and achievements to give Mistlog more to
              work with.
            </p>
          )}
          <p className="muted">Times marked ~ are rough guesses.</p>
        </Card>
      )}
    </>
  );
}

function PlanStep({ step, now, onSkip }: { step: Step; now: number; onSkip(): void }) {
  const { event } = step;
  const end = step.start + step.minutes * 60_000;
  const when = !event ? null : now < step.start ? `in ${countdown(step.start - now)}` : now < end ? "on now" : "over";
  return (
    <li className={event ? `event ${releaseClass(event.group)}` : ""}>
      <span className="plan-time">
        <b>{stepTime(step)}</b>
        {when && <small>{when}</small>}
      </span>
      <div>
        <strong>{step.title}</strong>
        <small>
          {event && `${event.map}. `}
          {step.why}
        </small>
        {step.progress && (
          <Bar
            value={step.progress.current}
            max={step.progress.max}
            label={step.title}
            tone={step.kind === "vault" ? "violet" : ""}
          />
        )}
      </div>
      <div className="plan-actions">
        {event && <CopyWaypoint event={event} />}
        {step.wiki && <WikiLink title={step.wiki} />}
        <button className="link" aria-label={`Skip ${step.title}`} onClick={onSkip}>
          Skip
        </button>
      </div>
    </li>
  );
}
