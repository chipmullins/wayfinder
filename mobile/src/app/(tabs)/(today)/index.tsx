import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet } from "react-native";
import { DailiesView } from "@/components/today/Dailies";
import { Overview } from "@/components/today/Overview";
import { RaidsView } from "@/components/today/Raids";
import { WeekliesView } from "@/components/today/Weeklies";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Card } from "@/components/ui";
import { colors } from "@/lib/theme";

const VIEWS = {
  overview: ["Overview", Overview],
  dailies: ["Dailies", DailiesView],
  weeklies: ["Weeklies", WeekliesView],
  raids: ["Raids & dungeons", RaidsView],
} as const;
type View = keyof typeof VIEWS;

export default function Today() {
  const { view: asked } = useLocalSearchParams<{ view?: string }>();
  const view: View = asked && asked in VIEWS ? (asked as View) : "overview";
  const [, Content] = VIEWS[view];
  return (
    <Screen main logo title="Today">
      <Card tight>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: "space-between" }}
        >
          {(Object.keys(VIEWS) as View[]).map((key) => (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: key === view }}
              onPress={() => router.setParams({ view: key })}
              style={[styles.view, key === view && { backgroundColor: colors.plum }]}
            >
              <Text kind="label" color={key === view ? colors.card : colors.ink}>
                {VIEWS[key][0]}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </Card>
      <Content />
    </Screen>
  );
}

const styles = StyleSheet.create({
  view: { minHeight: 44, justifyContent: "center", paddingHorizontal: 9, borderRadius: 4 },
});
