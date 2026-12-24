import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { number } from "@shared/format";
import type { Achievement, AchievementGroup } from "@shared/types";
import { AchievementRow } from "@/components/AchievementRow";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Card, Icon, Loaded, Muted, Pills, Problem, Row } from "@/components/ui";
import { usePlayerData } from "@/lib/api";

type Tab = "near" | "tracked" | "browse";

export default function Achievements() {
  const query = usePlayerData<{ problem: string | null; points: number | null; groups: AchievementGroup[] }>(
    "/achievements",
  );
  const [tab, setTab] = useState<Tab>("near");
  const points = query.data?.points;
  return (
    <Screen title="Achievements" note={points != null ? `${number(points)} achievement points` : null}>
      <Card tight>
        <Pills
          even
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            ["near", "Almost there"],
            ["tracked", "Starred"],
            ["browse", "Browse"],
          ]}
        />
      </Card>
      <Problem>{query.data?.problem}</Problem>
      {tab === "browse" ? (
        <Loaded query={query}>
          {({ groups }) => (
            <>
              {groups.map((group) => (
                <Group key={group.id} group={group} />
              ))}
            </>
          )}
        </Loaded>
      ) : (
        <List key={tab} tab={tab} />
      )}
    </Screen>
  );
}

function List({ tab }: { tab: "near" | "tracked" }) {
  const query = usePlayerData<{ achievements: Achievement[] }>(`/achievements/${tab}`);
  return (
    <Loaded query={query}>
      {({ achievements }) => (
        <Card title={tab === "near" ? "Almost there" : "Starred"}>
          {achievements.length ? (
            <View>
              {achievements.map((a, i) => (
                <AchievementRow key={a.id} achievement={a} last={i === achievements.length - 1} />
              ))}
            </View>
          ) : (
            <Muted>
              {tab === "near"
                ? "Nothing in progress right now. Browse the categories to find something to start."
                : "You haven't starred any achievements. Star one to keep it here."}
            </Muted>
          )}
        </Card>
      )}
    </Loaded>
  );
}

function Group({ group }: { group: AchievementGroup }) {
  const [open, setOpen] = useState(false);
  const sum = (pick: "done" | "total") => group.categories.reduce((total, c) => total + c[pick], 0);
  return (
    <Card>
      <Row
        last
        onPress={() => setOpen(!open)}
        right={
          <Text kind="small">
            {number(sum("done"))}/{number(sum("total"))}
          </Text>
        }
      >
        <Text kind="heading">{group.name}</Text>
      </Row>
      {open && (
        <View>
          {group.categories.map((c, i) => (
            <Row
              key={c.id}
              last={i === group.categories.length - 1}
              left={<Icon src={c.icon} name={c.name} size={32} />}
              onPress={() =>
                router.push({ pathname: "/account/achievements/[category]", params: { category: String(c.id) } })
              }
              right={
                <Text kind="small">
                  {c.done}/{c.total}
                </Text>
              }
            >
              {c.name}
            </Row>
          ))}
        </View>
      )}
    </Card>
  );
}
