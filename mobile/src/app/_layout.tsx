import { Alegreya_700Bold } from "@expo-google-fonts/alegreya/700Bold";
import { AlegreyaSans_400Regular } from "@expo-google-fonts/alegreya-sans/400Regular";
import { AlegreyaSans_500Medium } from "@expo-google-fonts/alegreya-sans/500Medium";
import { AlegreyaSans_700Bold } from "@expo-google-fonts/alegreya-sans/700Bold";
import { QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { OverlayHost } from "@/components/Overlay";
import { Background } from "@/components/Screen";
import { Failed } from "@/components/ui";
import { SelectedAccount, loadToken, queryClient, useAccounts, useMe } from "@/lib/api";
import { loadPrefs, usePrefs } from "@/lib/prefs";
import { prepareAlerts, useAlerts } from "@/lib/push";
import { colors } from "@/lib/theme";
import { useUpdates } from "@/lib/updates";
import { useUsage } from "@/lib/usage";

void SplashScreen.preventAutoHideAsync();
const stored = Promise.all([loadToken(), loadPrefs()]);
prepareAlerts().catch((err) => console.warn("Couldn't prepare alerts:", err));

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Alegreya_700Bold,
    AlegreyaSans_400Regular,
    AlegreyaSans_500Medium,
    AlegreyaSans_700Bold,
  });
  const [ready, setReady] = useState(false);
  useEffect(() => void stored.finally(() => setReady(true)), []);
  useUpdates();
  if (!ready || !(fontsLoaded || fontError)) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.paper }}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <App />
        <OverlayHost />
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

function App() {
  const me = useMe();
  const user = me.data?.user ?? null;
  const query = useAccounts(Boolean(user));
  const accounts = query.data;
  const chosen = usePrefs().account;
  const selected = useMemo(() => {
    const account = accounts?.find((a) => a.id === chosen) ?? accounts?.[0];
    return user && accounts && account ? { user, account, accounts } : null;
  }, [user, accounts, chosen]);

  const failed = !me.data && me.isError ? me : user && !accounts && query.isError ? query : null;
  const loaded = Boolean(me.data && (!user || accounts));
  useEffect(() => {
    if (loaded || failed) void SplashScreen.hideAsync();
  }, [loaded, failed]);

  if (failed)
    return (
      <View style={{ flex: 1, justifyContent: "center", padding: 14 }}>
        <Background />
        <Failed error={failed.error!} retry={() => void failed.refetch()} />
      </View>
    );
  if (!loaded) return null;
  return (
    <SelectedAccount value={selected}>
      <Navigation signedIn={Boolean(user)} connected={Boolean(selected)} admin={Boolean(user?.isAdmin)} />
      {selected && <Alerts />}
    </SelectedAccount>
  );
}

function Alerts() {
  useAlerts();
  return null;
}

function Navigation({ signedIn, connected, admin }: { signedIn: boolean; connected: boolean; admin: boolean }) {
  useUsage(signedIn);
  const home = connected ? "/" : signedIn ? "/connect" : "/welcome";
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}>
      <Stack.Protected guard={connected} redirectTo={home}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="alerts" />
        <Stack.Screen name="search" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn} redirectTo={home}>
        <Stack.Screen name="connect" />
        <Stack.Screen name="settings" />
      </Stack.Protected>
      <Stack.Protected guard={admin} redirectTo={home}>
        <Stack.Screen name="admin" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn} redirectTo={home}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="reset" />
      </Stack.Protected>
      <Stack.Protected guard={!connected} redirectTo={home}>
        <Stack.Screen name="guest" />
      </Stack.Protected>
    </Stack>
  );
}
