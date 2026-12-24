import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import type { Achievement } from "@shared/types";
import { AchievementRow } from "@/components/AchievementRow";
import { Screen } from "@/components/Screen";
import { Button, Card, Loaded, Muted, Pills } from "@/components/ui";
import { usePlayerData } from "@/lib/api";

type Filter = "all" | "open" | "done";
const PAGE = 30;

export default function Category() {
  const { category } = useLocalSearchParams<{ category: string }>();
  const query = usePlayerData<{ name: string; description: string; achievements: Achievement[] }>(
    `/achievements/categories/${encodeURIComponent(category)}`,
  );
  const [filter, setFilter] = useState<Filter>("all");
  const [limit, setLimit] = useState(PAGE);
  return (
    <Screen title={query.data?.name ?? "Achievements"}>
      <Loaded query={query}>
        {({ description, achievements }) => {
          const matching = achievements.filter(
            (a) => filter === "all" || (filter === "done") === (a.status === "done"),
          );
          const shown = matching.slice(0, limit);
          return (
            <Card>
              {!!description && <Muted>{description}</Muted>}
              <Pills
                even
                label="Filter"
                value={filter}
                onChange={(next) => {
                  setFilter(next);
                  setLimit(PAGE);
                }}
                options={[
                  ["all", "All"],
                  ["open", "To do"],
                  ["done", "Done"],
                ]}
              />
              {shown.length ? (
                <View>
                  {shown.map((a, i) => (
                    <AchievementRow key={a.id} achievement={a} last={i === shown.length - 1} />
                  ))}
                </View>
              ) : (
                <Muted>Nothing here.</Muted>
              )}
              {matching.length > limit && <Button onPress={() => setLimit(limit + PAGE)}>Show more</Button>}
            </Card>
          );
        }}
      </Loaded>
    </Screen>
  );
}
