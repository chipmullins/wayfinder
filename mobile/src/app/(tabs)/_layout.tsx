import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "@/components/TabBar";
import { colors } from "@/lib/theme";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, freezeOnBlur: true, sceneStyle: { backgroundColor: colors.paper } }}
    >
      <Tabs.Screen name="(today)" />
      <Tabs.Screen name="events" />
      <Tabs.Screen name="map" />
      <Tabs.Screen name="trade" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}
