import { useMutation } from "@tanstack/react-query";
import { router, type Href } from "expo-router";
import { View } from "react-native";
import { ago } from "@shared/format";
import { syncNow, useAccounts, useMe, useSignOut } from "@/lib/api";
import { closeSheet } from "@/lib/overlay";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { colors } from "@/lib/theme";
import { useNow } from "@/lib/ticker";
import { CheckIcon } from "./icons";
import { Text } from "./Text";
import { Button, Notice, Row } from "./ui";

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function AccountMenu() {
  const now = useNow(30_000);
  const user = useMe().data?.user;
  const accounts = useAccounts(Boolean(user)).data ?? [];
  const chosen = usePrefs().account;
  const account = accounts.find((a) => a.id === chosen) ?? accounts[0];
  const sync = useMutation({ mutationFn: syncNow });
  const signOut = useSignOut();
  const go = (to: Href) => {
    closeSheet();
    router.push(to);
  };
  if (!account) return null;
  return (
    <>
      <Text kind="heading">{account.name}</Text>
      {accounts.length > 1 && (
        <View>
          {accounts.map((a) => (
            <Row
              key={a.id}
              selected={a.id === account.id}
              onPress={() => {
                setPrefs({ account: a.id });
                closeSheet();
              }}
              right={a.id === account.id ? <CheckIcon color={colors.green} /> : <View />}
            >
              <Text kind="strong">{a.name}</Text>
              <Text kind="small">{a.id === account.id ? "Showing now" : sentence(ago(a.lastSyncedAt, now))}</Text>
            </Row>
          ))}
        </View>
      )}
      <Button tone="primary" disabled={sync.isPending} onPress={() => sync.mutate(account.id)}>
        {sync.isPending ? "Syncing…" : "Sync now"}
      </Button>
      {sync.isError ? (
        <Notice tone="error">{sync.error.message}</Notice>
      ) : (
        <Text kind="small" style={{ textAlign: "center" }}>
          {sentence(ago(account.lastSyncedAt, now))}
        </Text>
      )}
      <View>
        <Row onPress={() => go("/connect")}>Connect another account</Row>
        <Row onPress={() => go("/settings")}>Settings</Row>
        {user?.isAdmin && <Row onPress={() => go("/admin")}>Admin</Row>}
        <Row last right={<View />} onPress={() => signOut.mutate(undefined, { onSuccess: () => closeSheet() })}>
          Sign out
        </Row>
      </View>
      {signOut.isError && <Notice tone="error">{signOut.error.message}</Notice>}
    </>
  );
}
