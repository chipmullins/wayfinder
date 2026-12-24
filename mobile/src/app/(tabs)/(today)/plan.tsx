import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { clock, countdown } from "@shared/format";
import { PLAN_LENGTHS, makePlan, type PlanLength, type Step } from "@shared/plan";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import {
  Bar,
  Button,
  Card,
  CheckBox,
  Failed,
  Link,
  Loading,
  Muted,
  Notice,
  Pills,
  Problem,
  WikiLink,
} from "@/components/ui";
import { serverNow } from "@/lib/api";
import { stepTime, usePlanData } from "@/lib/plan";
import { setPrefs, usePrefs, type Prefs } from "@/lib/prefs";
import { copyWaypoint } from "@/lib/push";
import { colors, releaseColors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";

const LENGTH_NAMES: Record<PlanLength, string> = { 15: "15 min", 30: "30 min", 60: "1 hour", 120: "2 hours" };

export default function Plan() {
  const { data, failed } = usePlanData();
  const choices = usePrefs().plan;
  // The plan keeps its start time, so steps don't move around while you follow them.
  const [madeAt, setMadeAt] = useState(serverNow);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const choose = (change: Partial<Prefs["plan"]>) => {
    setPrefs({ plan: { ...choices, ...change } });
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
  return (
    <Screen title="What should I do now?">
      <Card>
        <Text kind="strong">How long do you have?</Text>
        <Pills
          even
          label="Time you have"
          value={choices.minutes}
          onChange={(minutes) => choose({ minutes })}
          options={PLAN_LENGTHS.map((length) => [length, LENGTH_NAMES[length]])}
        />
        <View style={{ flexDirection: "row", gap: 22 }}>
          <CheckBox on={choices.pvp} onChange={(pvp) => choose({ pvp })}>
            Include PvP
          </CheckBox>
          <CheckBox on={choices.wvw} onChange={(wvw) => choose({ wvw })}>
            Include WvW
          </CheckBox>
        </View>
        {data?.dailies.vault.daily?.current === false && (
          <Notice>
            Your Wizard's Vault list is from before the reset. Log in to the game, then pull down to sync, to get
            today's objectives into the plan.
          </Notice>
        )}
      </Card>
      <Problem>{data?.problem}</Problem>
      {failed && !steps ? (
        <Failed error={failed.error!} retry={() => void failed.refetch()} />
      ) : !steps ? (
        <Loading />
      ) : (
        <Card
          title={`Your plan until ${clock(madeAt + choices.minutes * 60_000)}`}
          aside={<Link onPress={startOver}>Start over</Link>}
        >
          <View>
            {steps.map((step, i) => (
              <PlanStep key={step.id} step={step} last={i === steps.length - 1} onSkip={() => skip(step.id)} />
            ))}
          </View>
          <Muted>
            {steps.length
              ? "Times marked ~ are rough guesses."
              : "Nothing left that fits. Try a longer session, or star some events and achievements to give Mistlog more to work with."}
          </Muted>
        </Card>
      )}
    </Screen>
  );
}

function PlanStep({ step, last, onSkip }: { step: Step; last: boolean; onSkip(): void }) {
  const now = useNow();
  const { event } = step;
  const end = step.start + step.minutes * 60_000;
  const when = !event ? null : now < step.start ? `in ${countdown(step.start - now)}` : now < end ? "on now" : "over";
  return (
    <View style={styles.step}>
      {!last && <View style={styles.trail} />}
      <View style={[styles.dot, event && { backgroundColor: releaseColors(event.group).strong }]} />
      <Text kind="strong">
        {stepTime(step)}
        {when && <Text kind="small">{`  ${when}`}</Text>}
      </Text>
      <Text kind="strong">{step.title}</Text>
      <Text kind="small">
        {event && `${event.map}. `}
        {step.why}
      </Text>
      {step.progress && (
        <Bar
          value={step.progress.current}
          max={step.progress.max}
          label={step.title}
          tone={step.kind === "vault" ? "violet" : "gold"}
        />
      )}
      <View style={styles.actions}>
        {event?.waypoint && (
          <Button onPress={() => void copyWaypoint(event.waypoint!)} label={`Copy waypoint for ${event.name}`}>
            Copy waypoint
          </Button>
        )}
        {step.wiki && <WikiLink title={step.wiki} />}
        <Link onPress={onSkip} label={`Skip ${step.title}`}>
          Skip
        </Link>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { paddingLeft: 26, paddingTop: 4, paddingBottom: 14, gap: 1 },
  trail: { position: "absolute", left: 7, top: 14, bottom: -14, width: 4, borderRadius: 3, backgroundColor: "#e0aa8a" },
  dot: {
    position: "absolute",
    left: 2,
    top: 9,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.card,
    backgroundColor: "#c8553d",
  },
  actions: { flexDirection: "row", alignItems: "center", gap: 20, marginTop: 8, minHeight: 30 },
});
