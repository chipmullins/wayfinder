import { useMutation } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useContext, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import type { Account } from "@shared/types";
import { Announcements } from "@/components/Announcements";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Field, Link, Notice, openWeb } from "@/components/ui";
import { SelectedAccount, api, queryClient, useSignOut } from "@/lib/api";
import { setPrefs } from "@/lib/prefs";
import { colors } from "@/lib/theme";

const PERMISSIONS: [name: string, use: string][] = [
  ["account", "name and basics"],
  ["characters", "your characters"],
  ["inventories", "bags, bank and materials"],
  ["progression", "achievements and dailies"],
  ["wallet", "currencies"],
  ["builds", "skills, traits and gear"],
  ["tradingpost", "your orders and sales"],
];

export default function Connect() {
  const selected = useContext(SelectedAccount);
  const [key, setKey] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const signOut = useSignOut();
  const finish = async () => {
    await queryClient.invalidateQueries({ queryKey: ["accounts"] });
    setFinished(true);
  };
  const connect = useMutation({
    mutationFn: () => api<{ account: Account }>("/accounts", "POST", { key: key.trim() }),
    onSuccess: async ({ account }) => {
      setPrefs({ account: account.id });
      const absent = PERMISSIONS.map(([name]) => name).filter((name) => !account.permissions.includes(name));
      if (absent.length) setMissing(absent);
      else await finish();
    },
  });
  // The other screens only exist once the new account has arrived.
  const done = finished && Boolean(selected);
  useEffect(() => {
    if (done) router.dismissTo("/");
  }, [done]);
  const first = !selected;
  return (
    <Screen
      title={first ? "Connect your account" : "Connect another account"}
      note="An API key lets Mistlog read your account. It can't change anything."
      back={!first}
      refresh={async () => {}}
    >
      {first && <Announcements />}
      <Card style={{ gap: 14 }}>
        <View style={{ gap: 8 }}>
          <Text>
            1. Open{" "}
            <Text
              kind="link"
              style={{ fontSize: 16 }}
              onPress={() => openWeb("https://account.arena.net/applications")}
            >
              your ArenaNet applications page
            </Text>
            .
          </Text>
          <Text>2. Choose New Key and name it Mistlog.</Text>
          <Text>3. Tick these permissions, then create the key and paste it here.</Text>
        </View>
        <View style={styles.permissions}>
          {PERMISSIONS.map(([name, use]) => {
            const absent = missing.includes(name);
            return (
              <View key={name} style={styles.permission}>
                <Text kind="strong" color={absent ? colors.bad : undefined}>
                  {name}
                </Text>
                <Text kind="small" color={absent ? colors.bad : undefined}>
                  {absent ? "missing" : use}
                </Text>
              </View>
            );
          })}
        </View>
        <Field
          label="API key"
          value={key}
          onChangeText={setKey}
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="off"
          maxLength={100}
        />
        <Button onPress={() => void Clipboard.getStringAsync().then((text) => setKey(text.trim().slice(0, 100)))}>
          Paste from clipboard
        </Button>
        {connect.isError && <Notice tone="error">{connect.error.message}</Notice>}
        {missing.length > 0 && (
          <>
            <Notice>
              Connected, but the key is missing {missing.join(", ")}, so some screens will be empty. Paste a new key to
              fix that, or continue anyway.
            </Notice>
            <Button onPress={() => void finish()}>Continue anyway</Button>
          </>
        )}
        <Button
          tone="primary"
          disabled={!key.trim() || connect.isPending}
          onPress={() => {
            setMissing([]);
            connect.mutate();
          }}
        >
          {connect.isPending ? "Reading your account…" : "Connect account"}
        </Button>
        <Text kind="small">Mistlog encrypts your key and only ever sends it to the official GW2 API.</Text>
      </Card>
      {first && (
        <Card>
          <View style={styles.links}>
            <Link to="/guest/events">Event timer</Link>
            <Link to="/guest/map">World map</Link>
            <Link to="/settings">Settings</Link>
            <Link disabled={signOut.isPending} onPress={() => signOut.mutate()}>
              Sign out
            </Link>
          </View>
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  permissions: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.well },
  permission: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 3 },
  links: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 14 },
});
