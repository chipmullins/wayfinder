import { View } from "react-native";
import { roughly } from "@shared/format";
import type { Weeklies } from "@shared/types";
import { usePlayerData } from "@/lib/api";
import { useNow } from "@/lib/ticker";
import { Text } from "../Text";
import { Bar, Card, Link, Loaded, Muted, Problem } from "../ui";
import { Frequenter, NEEDS_PROGRESSION, VaultList, doneCount } from "../vault";

const Details = () => <Link to={{ pathname: "/", params: { view: "raids" } }}>Details</Link>;

export function WeekliesView() {
  const query = usePlayerData<Weeklies>("/weeklies");
  const now = useNow(30_000);
  return (
    <Loaded query={query}>
      {({ problem, resets, vault, raids, dungeons: { list, frequenter } }) => {
        const runs = list.flatMap(({ paths }) => paths.flatMap((path) => path.done.filter(Boolean))).length;
        return (
          <>
            <Problem>{problem}</Problem>
            <Card title="Weekly Wizard's Vault" aside={<Muted>{`${roughly(resets.weekly - now)} left`}</Muted>}>
              <VaultList vault={vault} period="this week's" />
            </Card>
            <Card title="Raids this week" aside={<Details />}>
              {raids?.length ? (
                raids.map(({ id, name, encounters }) => (
                  <View key={id}>
                    <Text>{name}</Text>
                    <Bar value={doneCount(encounters)} max={encounters.length} label={name} tone="green" />
                  </View>
                ))
              ) : (
                <Muted>{NEEDS_PROGRESSION}</Muted>
              )}
            </Card>
            <Card title="Dungeons this week" aside={<Details />}>
              <Text>
                {runs
                  ? `${runs} ${runs === 1 ? "path" : "paths"} finished since Monday.`
                  : "No paths finished since Monday."}
              </Text>
              {frequenter && <Frequenter progress={frequenter} />}
            </Card>
          </>
        );
      }}
    </Loaded>
  );
}
