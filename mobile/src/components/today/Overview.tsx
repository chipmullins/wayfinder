import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { makePlan } from "@shared/plan";
import { comingUp, happeningNow } from "@shared/timer";
import { number } from "@shared/format";
import type { CharacterSummary, Dailies, Overview as OverviewData, PlaySession } from "@shared/types";
import { useEvents, usePlayerData } from "@/lib/api";
import { byBirthday, daysUntil } from "@/lib/birthdays";
import { stepTime, usePlanData } from "@/lib/plan";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { startWithEverything } from "@/lib/push";
import { useNow } from "@/lib/ticker";
import { EventRow } from "../events";
import { SessionSummary, sessionTime } from "../sessions";
import { Text } from "../Text";
import {
  Bar,
  Button,
  Card,
  Coins,
  Icon,
  Link,
  Loaded,
  Loading,
  Muted,
  Notice,
  Pills,
  Portrait,
  Problem,
  Row,
} from "../ui";
import { Checks, NEEDS_PROGRESSION, VaultCard, doneCount } from "../vault";

export function Overview() {
  const overview = usePlayerData<OverviewData>("/overview");
  return (
    <>
      <AlertQuestion />
      <Problem>{overview.data?.problem}</Problem>
      <NextEvents />
      <PlanTeaser />
      <Loaded query={overview}>
        {({ dailies, near, wallet, characters }) => (
          <>
            <VaultCard vault={dailies.vault} />
            <Checklist dailies={dailies} />
            <Card title="Almost there" aside={<Link to="/account/achievements">More like this</Link>}>
              {near.map((a) => (
                <View key={a.id} style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
                  <Icon src={a.icon} name={a.name} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text kind="strong">{a.name}</Text>
                    <Bar value={a.current} max={a.max} label={a.name} />
                  </View>
                </View>
              ))}
              {!near.length && <Muted>No achievements in progress.</Muted>}
            </Card>
            <LastSession />
            <Birthdays characters={characters} />
            <Card title="Wallet" aside={<Link to="/account/wallet">All currencies</Link>}>
              <View>
                {wallet?.map((c, i) => (
                  <Row
                    key={c.id}
                    last={i === wallet.length - 1}
                    left={<Icon src={c.icon} name={c.name} size={28} />}
                    right={<Text kind="strong">{c.isCoin ? <Coins copper={c.amount} /> : number(c.amount)}</Text>}
                  >
                    {c.name}
                  </Row>
                ))}
              </View>
              {!wallet?.length && <Muted>No currencies to show.</Muted>}
            </Card>
          </>
        )}
      </Loaded>
    </>
  );
}

/** Asked once, in our own words, before the phone shows its question. */
function AlertQuestion() {
  if (usePrefs().alerts !== null) return null;
  return (
    <Card title="Get alerts on this phone?">
      <Text>
        Mistlog can tell you when an event you starred is about to start, something sells, a price is reached, a reset
        is near or a character has a birthday.
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button style={{ flex: 1 }} onPress={() => setPrefs({ alerts: false })}>
          Not now
        </Button>
        <Button style={{ flex: 1 }} tone="primary" onPress={() => void startWithEverything()}>
          Turn on alerts
        </Button>
      </View>
    </Card>
  );
}

function NextEvents() {
  const now = useNow(15_000);
  const query = useEvents();
  const { data } = query;
  const tracked = data?.events.filter((event) => data.tracked.includes(event.id)) ?? [];
  const source = tracked.length ? tracked : (data?.events.filter((event) => event.group === "World bosses") ?? []);
  const runs = [...happeningNow(source, now), ...comingUp(source, now, 86_400_000)].slice(0, 5);
  return (
    <Card
      title={tracked.length ? "Your next events" : "Next world bosses"}
      aside={<Link onPress={() => router.navigate("/events")}>Event timer</Link>}
    >
      <Loaded query={query}>
        {() => (
          <View>
            {runs.map((run, i) => (
              <EventRow key={`${run.event.id}${run.start}`} run={run} last={i === runs.length - 1} />
            ))}
          </View>
        )}
      </Loaded>
      {data && !tracked.length && <Muted>Star events in the timer to see them here.</Muted>}
    </Card>
  );
}

const NONE: ReadonlySet<string> = new Set();

function PlanTeaser() {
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
        steps.map((step) => (
          <View key={step.id} style={{ flexDirection: "row", gap: 10 }}>
            <Text kind="strong" style={{ width: 66 }}>
              {stepTime(step)}
            </Text>
            <View style={{ flex: 1 }}>
              <Text kind="strong">{step.title}</Text>
              <Text kind="small">{step.why}</Text>
            </View>
          </View>
        ))
      ) : (
        <Muted>Nothing left that fits. Enjoy the view.</Muted>
      )}
    </Card>
  );
}

type List = "worldBosses" | "mapChests";

function Checklist({ dailies }: { dailies: Dailies }) {
  const lists = (
    [
      ["worldBosses", "World bosses"],
      ["mapChests", "Map chests"],
    ] as [List, string][]
  ).filter(([key]) => dailies[key]);
  const [chosen, setChosen] = useState<List>("worldBosses");
  const list = lists.some(([key]) => key === chosen) ? chosen : lists[0]?.[0];
  const items = list && dailies[list];
  return (
    <Card
      title="Today's checklist"
      aside={<Link to={{ pathname: "/", params: { view: "dailies" } }}>All dailies</Link>}
    >
      {items ? (
        <>
          <Pills
            even
            label="Checklist"
            value={list}
            onChange={setChosen}
            options={lists.map(([key, title]) => [key, `${title} ${doneCount(dailies[key]!)}/${dailies[key]!.length}`])}
          />
          <Checks items={items} />
        </>
      ) : (
        <Muted>{NEEDS_PROGRESSION}</Muted>
      )}
    </Card>
  );
}

function LastSession() {
  const latest = usePlayerData<{ sessions: PlaySession[] }>("/sessions?limit=1").data?.sessions[0];
  if (!latest) return null;
  return (
    <Card title="Last session" aside={<Link to="/account/progress">What you earned</Link>}>
      <SessionSummary session={latest} />
      <Muted>{sessionTime(latest)}</Muted>
    </Card>
  );
}

function Birthdays({ characters }: { characters: CharacterSummary[] }) {
  const now = useNow(60_000);
  if (!characters.length) return null;
  const waiting = characters.filter((c) => c.birthday.waitingSince).length;
  const next = byBirthday(characters).slice(0, 3);
  return (
    <Card title="Next birthdays" aside={<Link to="/account/birthdays">All birthdays</Link>}>
      <View>
        {next.map((c, i) => (
          <Row
            key={c.name}
            last={i === next.length - 1}
            left={<Portrait src={c.icon} name={c.name} size={40} />}
            onPress={() => router.push({ pathname: "/account/characters/[name]", params: { name: c.name } })}
          >
            <Text kind="strong">{c.name}</Text>
            <Text kind="small">
              {daysUntil(c.birthday.at, now)}, turns {c.birthday.turns}
            </Text>
          </Row>
        ))}
      </View>
      {waiting > 0 && (
        <Muted>{waiting === 1 ? "1 character has" : `${waiting} characters have`} a gift waiting in the mail.</Muted>
      )}
    </Card>
  );
}
