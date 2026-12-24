import type { BottomTabBarProps } from "expo-router/js-tabs";
import type { ReactNode } from "react";
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@/lib/theme";
import { AccountIcon, EventsIcon, MapIcon, TodayIcon, TradeIcon } from "./icons";
import { Text } from "./Text";
import { TornEdge } from "./Torn";

type Draw = (props: { color: string }) => ReactNode;
const TABS: Record<string, [label: string, Icon: Draw]> = {
  "(today)": ["Today", TodayIcon],
  events: ["Events", EventsIcon],
  map: ["Map", MapIcon],
  trade: ["Trade", TradeIcon],
  account: ["Account", AccountIcon],
};

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // The iPhone's home bar can sit close to the labels. Android may have buttons there.
  const space = Platform.OS === "ios" ? bottom - 10 : bottom;
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(space, 8) }]} accessibilityRole="tablist">
      <View style={styles.edge} pointerEvents="none">
        <TornEdge side="top" length={width + 24} />
      </View>
      {state.routes.map((route, i) => {
        const [label, Icon] = TABS[route.name] ?? [];
        if (!label || !Icon) return null;
        const on = state.index === i;
        const color = on ? colors.red : colors.soft;
        const press = () => {
          const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
          if (!on && !event.defaultPrevented) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            onPress={press}
            style={styles.tab}
          >
            <Icon color={color} />
            <Text kind="label" color={color} maxFontSizeMultiplier={1.1} style={{ fontSize: 13.5, lineHeight: 17 }}>
              {label}
            </Text>
            <View style={[styles.mark, !on && { opacity: 0 }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    paddingTop: 12,
    paddingHorizontal: 4,
    backgroundColor: colors.card,
    boxShadow: "0 -10px 22px -8px rgba(82, 30, 14, 0.45)",
  },
  edge: { position: "absolute", top: -6, left: -12, height: 16 },
  tab: { flex: 1, alignItems: "center", gap: 2, minHeight: 50 },
  mark: {
    width: 44,
    height: 4,
    borderRadius: 3,
    backgroundColor: colors.stroke,
    transform: [{ rotate: "-1.5deg" }],
  },
});
