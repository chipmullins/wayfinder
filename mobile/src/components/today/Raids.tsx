import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { roughly } from "@shared/format";
import type { Weeklies } from "@shared/types";
import { serverNow, usePlayerData } from "@/lib/api";
import { colors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { Tick } from "../icons";
import { Text } from "../Text";
import { Bar, Card, Loaded, Muted, Pills, Problem, WikiLink } from "../ui";
import { Checks, Frequenter, NEEDS_PROGRESSION, doneCount } from "../vault";

export function RaidsView() {
  const query = usePlayerData<Weeklies>("/weeklies");
  const [tab, setTab] = useState<"raids" | "dungeons">("raids");
  return (
    <>
      <Card tight>
        <Pills
          even
          label="Show"
          value={tab}
          onChange={setTab}
          options={[
            ["raids", "Raids"],
            ["dungeons", "Dungeons"],
          ]}
        />
      </Card>
      <Loaded query={query}>
        {(data) => (
          <>
            <Problem>{data.problem}</Problem>
            {tab === "raids" ? <Raids data={data} /> : <Dungeons dungeons={data.dungeons} />}
          </>
        )}
      </Loaded>
    </>
  );
}

function Raids({ data: { raids, resets } }: { data: Weeklies }) {
  const now = useNow(30_000);
  const encounters = raids?.flatMap((wing) => wing.encounters) ?? [];
  return (
    <Card title="Raids this week" aside={<Muted>{`${roughly(resets.weekly - now)} left`}</Muted>}>
      {raids?.length ? (
        <>
          <Bar value={doneCount(encounters)} max={encounters.length} label="Raid encounters done" tone="green" />
          {raids.map((wing) => (
            <View key={wing.id} style={{ marginTop: 4 }}>
              <View style={styles.wing}>
                <Text kind="strong" accessibilityRole="header" style={{ flex: 1 }}>
                  {wing.name}
                </Text>
                <WikiLink title={wing.name} />
              </View>
              <Bar value={doneCount(wing.encounters)} max={wing.encounters.length} label={wing.name} tone="green" />
              <Checks items={wing.encounters} />
            </View>
          ))}
          <Muted>The GW2 API doesn't report single-boss raids, the ones that used to be strike missions.</Muted>
        </>
      ) : (
        <Muted>{NEEDS_PROGRESSION}</Muted>
      )}
    </Card>
  );
}

const weekday = (day: number, weekday: "narrow" | "long") =>
  new Date(day).toLocaleDateString([], { weekday, timeZone: "UTC" });

function Dungeons({ dungeons: { days, list, frequenter } }: { dungeons: Weeklies["dungeons"] }) {
  const now = serverNow();
  const missed = days.some(({ day, known, today }) => !known && !today && day < now);
  const counted = new Set(frequenter?.paths);
  return (
    <>
      {frequenter && (
        <Card>
          <Frequenter progress={frequenter} />
        </Card>
      )}
      <Card title="Dungeons this week">
        {list.map((dungeon) => (
          <View key={dungeon.id}>
            <View style={styles.path}>
              <Text kind="strong" accessibilityRole="header" style={{ flex: 1, alignSelf: "center" }}>
                {dungeon.name}
              </Text>
              {days.map(({ day, today }) => (
                <View key={day} style={[styles.day, today && styles.today]} accessible={false}>
                  <Text kind="small" color={today ? colors.gold : colors.soft}>
                    {weekday(day, "narrow")}
                  </Text>
                </View>
              ))}
            </View>
            {dungeon.paths.map((path) => (
              <View
                key={path.id}
                style={styles.path}
                accessible
                accessibilityLabel={`${path.name}. ${
                  days
                    .filter((_, i) => path.done[i])
                    .map(({ day }) => `Done ${weekday(day, "long")}`)
                    .join(", ") || "Not done this week"
                }`}
              >
                <Text style={{ flex: 1, alignSelf: "center", fontSize: 15, lineHeight: 19 }}>
                  {path.name}
                  {counted.has(path.id) && " ★"}
                </Text>
                {days.map(({ day, today, known }, i) => (
                  <View key={day} style={[styles.day, today && styles.today]}>
                    {known ? <Tick size={19} done={path.done[i]!} /> : day < now && <Text kind="small">–</Text>}
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
        <Muted>
          Days start at the daily reset, 00:00 UTC.
          {counted.size > 0 && " A ★ marks paths that already count toward your next Dungeon Frequenter reward."}
          {missed &&
            " A dash means Mistlog didn't check that day. The GW2 API only shows today's paths, so earlier ones can't be filled in."}
        </Muted>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  wing: { flexDirection: "row", alignItems: "center", gap: 8 },
  path: {
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 34,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  day: { width: 27, alignItems: "center", justifyContent: "center" },
  today: { backgroundColor: "rgba(242,225,188,0.5)" },
});
