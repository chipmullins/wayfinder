import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { number } from "@shared/format";
import type { GoalSummary, Item } from "@shared/types";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Bar, Card, Coins, ItemIcon, Loaded, Muted, Notice, Problem, Row, SearchInput } from "@/components/ui";
import { api, reloadPlayer, usePlayerData, useSelected } from "@/lib/api";
import { colors, rarityColor } from "@/lib/theme";

const openGoal = (id: string) => router.push({ pathname: "/account/goals/[id]", params: { id } });

export default function Goals() {
  const query = usePlayerData<{ problem: string | null; goals: GoalSummary[] }>("/goals");
  return (
    <Screen title="Goals">
      <Loaded query={query}>
        {({ problem, goals }) => (
          <>
            <Problem>{problem}</Problem>
            {goals.map(({ id, item, quantity, progress, cost }) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => openGoal(id)}
                style={({ pressed }) => pressed && { opacity: 0.7 }}
              >
                <Card>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 13 }}>
                    <ItemIcon item={item} size={52} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text kind="heading" color={rarityColor(item.rarity)} style={{ fontSize: 18, lineHeight: 23 }}>
                        {quantity > 1 && `${number(quantity)} `}
                        {item.name}
                      </Text>
                      <Bar asPercent value={progress} max={1} label={`${item.name} progress`} />
                      <Text kind="small">
                        {cost > 0 ? (
                          <>
                            About <Coins copper={cost} /> to go
                          </>
                        ) : (
                          "Nothing left to buy"
                        )}
                      </Text>
                    </View>
                  </View>
                </Card>
              </Pressable>
            ))}
            {goals.length > 1 && (
              <Card>
                <Muted>Each goal counts everything you own, so two goals can lean on the same materials.</Muted>
              </Card>
            )}
            <Picker first={!goals.length} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Picker({ first }: { first: boolean }) {
  const { account } = useSelected();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  // Waits for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const isSearch = search.length >= 2;
  const results = usePlayerData<{ items: Item[] }>(`/goals/items?q=${encodeURIComponent(isSearch ? search : "")}`);
  const add = useMutation({
    mutationFn: (itemId: number) => api<{ id: string }>(`/accounts/${account.id}/goals`, "POST", { itemId }),
    onSuccess: ({ id }) => {
      void reloadPlayer();
      openGoal(id);
    },
  });
  return (
    <Card title="Add a goal">
      {first && (
        <Muted>
          Pick a legendary or anything else you can craft. Mistlog counts what you already own and works out the rest.
        </Muted>
      )}
      <SearchInput label="Find any craftable item" value={text} onChangeText={setText} />
      {add.isError && <Notice tone="error">{add.error.message}</Notice>}
      <Loaded query={results}>
        {({ items }) =>
          items.length ? (
            <View>
              {items.map((item, i) => (
                <Row
                  key={item.id}
                  last={i === items.length - 1}
                  left={<ItemIcon item={item} size={36} />}
                  onPress={() => !add.isPending && add.mutate(item.id)}
                  label={`Plan ${item.name}`}
                  right={
                    <Text kind="label" color={colors.gold}>
                      Plan
                    </Text>
                  }
                >
                  <Text kind="strong" color={rarityColor(item.rarity)}>
                    {item.name}
                  </Text>
                  <Text kind="small">{item.type}</Text>
                </Row>
              ))}
            </View>
          ) : (
            <Muted>
              {isSearch
                ? "Nothing craftable by that name."
                : "Mistlog is still collecting recipes. This takes a minute or two the first time, so check back shortly."}
            </Muted>
          )
        }
      </Loaded>
    </Card>
  );
}
