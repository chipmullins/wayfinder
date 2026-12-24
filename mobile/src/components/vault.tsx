import { useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Check, Dailies, Vault, Weeklies } from "@shared/types";
import { colors } from "@/lib/theme";
import { Tick } from "./icons";
import { Bold, Text } from "./Text";
import { Bar, Card, Muted, Notice, Pills, Tag, WikiLink } from "./ui";

const NO_VAULT = "No objectives yet. They show up after you log in to the game and Mistlog syncs.";
export const NEEDS_PROGRESSION = "Nothing to show. This needs a key with the progression permission.";

export function VaultList({ vault, period }: { vault: Vault | null; period: string }) {
  if (!vault) return <Muted>{NO_VAULT}</Muted>;
  return (
    <>
      {!vault.current && <Notice>This list is from before the last reset. Log in to the game to get {period}.</Notice>}
      {vault.needed !== null && vault.done !== null && (
        <View>
          <Text>
            {vault.bonusClaimed
              ? "Bonus claimed"
              : `Finish ${vault.needed} for a bonus${vault.bonus ? ` of ${vault.bonus} Astral Acclaim` : ""}`}
          </Text>
          <Bar value={Math.min(vault.done, vault.needed)} max={vault.needed} label="Bonus progress" tone="violet" />
        </View>
      )}
      {vault.objectives.map((objective) => {
        const done = objective.current >= objective.max;
        return (
          <View key={objective.id} style={{ gap: 3 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
              <Tag>{objective.track}</Tag>
              <Text style={{ flex: 1 }}>{objective.title}</Text>
              <Text kind="label" color={objective.claimed ? colors.green : colors.violet}>
                {objective.claimed ? "Claimed" : done ? "Claim it" : `+${objective.acclaim}`}
              </Text>
            </View>
            <Bar
              value={objective.current}
              max={objective.max}
              label={objective.title}
              tone={done ? "green" : "violet"}
            />
          </View>
        );
      })}
    </>
  );
}

export function VaultCard({ vault }: { vault: Dailies["vault"] }) {
  const [tab, setTab] = useState<keyof Dailies["vault"]>("daily");
  return (
    <Card title="Wizard's Vault">
      <Pills
        even
        label="Objectives"
        value={tab}
        onChange={setTab}
        options={[
          ["daily", "Daily"],
          ["weekly", "Weekly"],
          ["special", "Special"],
        ]}
      />
      <VaultList vault={vault[tab]} period={tab === "weekly" ? "this week's" : "today's"} />
    </Card>
  );
}

export const doneCount = (checks: Check[]) => checks.filter((check) => check.done).length;

export const Checks = ({ items }: { items: Check[] }) => (
  <View style={styles.checks}>
    {items.map((item) => (
      <View
        key={item.id}
        style={styles.check}
        accessible
        accessibilityLabel={`${item.name}, ${item.done ? "done" : "not done"}`}
      >
        <Tick done={item.done} />
        <Text color={item.done ? colors.soft : colors.ink} style={{ flex: 1, lineHeight: 19 }}>
          {item.name}
        </Text>
      </View>
    ))}
  </View>
);

export const Checklist = ({ title, items }: { title: string; items: Check[] | null }) =>
  items && (
    <View style={{ gap: 4 }}>
      <Text kind="strong" accessibilityRole="header">
        {title}{" "}
        <Bold color={colors.gold}>
          {doneCount(items)}/{items.length}
        </Bold>
      </Text>
      <Checks items={items} />
    </View>
  );

/** Eight different paths earn a reward, and then the count starts over. */
export const Frequenter = ({ progress }: { progress: NonNullable<Weeklies["dungeons"]["frequenter"]> }) => (
  <View style={{ gap: 3 }}>
    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Text kind="strong">Dungeon Frequenter</Text>
      <WikiLink title="Dungeon Frequenter" />
    </View>
    <Bar value={progress.current} max={progress.max} label="Dungeon Frequenter" />
    <Text kind="small">Finish eight different paths, on any days, for 5 gold and a Chest of Dungeoneering.</Text>
  </View>
);

const styles = StyleSheet.create({
  checks: { flexDirection: "row", flexWrap: "wrap" },
  check: { width: "50%", flexDirection: "row", alignItems: "center", gap: 9, minHeight: 36, paddingRight: 6 },
});
