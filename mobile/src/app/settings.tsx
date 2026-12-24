import { useMutation } from "@tanstack/react-query";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, View } from "react-native";
import type { Account } from "@shared/types";
import { Credits } from "@/components/Credits";
import { MIN_PASSWORD, PasswordField } from "@/components/PasswordField";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Link, Muted, Notice, Pills, Row, Switch } from "@/components/ui";
import { api, endSession, queryClient, useAccounts, useMe, useSignOut } from "@/lib/api";
import { toast } from "@/lib/overlay";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { useAlertState } from "@/lib/push";
import { colors } from "@/lib/theme";

export default function Settings() {
  const user = useMe().data?.user;
  const accounts = useAccounts(Boolean(user)).data ?? [];
  const { reset, alerts, counted } = usePrefs();
  const alertState = useAlertState();
  const signOut = useSignOut();
  return (
    <Screen
      title="Settings"
      note={user?.email}
      refresh={() => queryClient.invalidateQueries({ queryKey: ["accounts"] })}
    >
      <Card title="Connected accounts" aside={<Link to="/connect">Connect another</Link>}>
        {accounts.length ? (
          <View>
            {accounts.map((account, i) => (
              <Connected key={account.id} account={account} last={i === accounts.length - 1} />
            ))}
          </View>
        ) : (
          <Muted>No GW2 account connected yet.</Muted>
        )}
      </Card>
      {accounts.length > 0 && (
        <Card title="Alerts">
          <Row last onPress={() => router.push({ pathname: "/alerts", params: { show: "choices" } })}>
            <Text>Choose what this phone gets</Text>
            <Text kind="small">
              {!alerts ? "Off" : alertState === "blocked" ? "Turned off in your phone's settings" : "On"}
            </Text>
          </Row>
        </Card>
      )}
      <Card title="Daily reset">
        <Text>Show the countdown as</Text>
        <Pills
          even
          label="Daily reset countdown"
          value={reset}
          onChange={(next) => setPrefs({ reset: next })}
          options={[
            ["stroke", "A brushstroke"],
            ["ribbon", "A ribbon"],
          ]}
        />
      </Card>
      <Card title="Privacy">
        <Switch
          on={counted}
          onChange={(on) => setPrefs({ counted: on })}
          note="Helps decide what to work on. Never what you search for or which character you open."
        >
          Count which screens I use
        </Switch>
      </Card>
      <ChangePassword />
      <Card title="Sign out">
        {signOut.isError && <Notice tone="error">{signOut.error.message}</Notice>}
        <Button disabled={signOut.isPending} onPress={() => signOut.mutate()}>
          Sign out
        </Button>
      </Card>
      <DeleteAccount />
      <Card title="About Mistlog">
        <Credits />
        <Text kind="small">Version {Constants.expoConfig?.version}</Text>
      </Card>
    </Screen>
  );
}

function Connected({ account, last }: { account: Account; last: boolean }) {
  const remove = useMutation({
    mutationFn: () => api(`/accounts/${account.id}`, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["accounts"] }),
    onError: (err) => toast(err.message),
  });
  const ask = () =>
    Alert.alert(`Disconnect ${account.name}?`, "This deletes its key and everything synced from it.", [
      { text: "Cancel", style: "cancel" },
      { text: "Disconnect", style: "destructive", onPress: () => remove.mutate() },
    ]);
  return (
    <Row
      last={last}
      right={
        <Button onPress={ask} disabled={remove.isPending} label={`Disconnect ${account.name}`}>
          Disconnect
        </Button>
      }
    >
      <Text kind="strong">{account.name}</Text>
      <Text kind="small" color={account.keyInvalid ? colors.bad : undefined}>
        {account.keyInvalid ? "The key no longer works. Connect a new one." : account.permissions.join(", ")}
      </Text>
    </Row>
  );
}

function ChangePassword() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const change = useMutation({
    mutationFn: () => api("/auth/password", "POST", { currentPassword, newPassword }),
    onSuccess: () => {
      setCurrent("");
      setNew("");
    },
  });
  return (
    <Card title="Change password">
      <PasswordField label="Current password" value={currentPassword} onChangeText={setCurrent} />
      <PasswordField fresh label="New password" value={newPassword} onChangeText={setNew} />
      {change.isError && <Notice tone="error">{change.error.message}</Notice>}
      {change.isSuccess && <Notice>Password changed. Other devices have been signed out.</Notice>}
      <Button
        disabled={!currentPassword || newPassword.length < MIN_PASSWORD || change.isPending}
        onPress={() => change.mutate()}
      >
        Change password
      </Button>
    </Card>
  );
}

function DeleteAccount() {
  const [password, setPassword] = useState("");
  const remove = useMutation({
    mutationFn: () => api("/auth/me", "DELETE", { password }),
    onSuccess: () => endSession(),
  });
  const ask = () =>
    Alert.alert("Delete your Mistlog account?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => remove.mutate() },
    ]);
  return (
    <Card title="Delete account">
      <Text>
        This removes your Mistlog account, your API keys and everything synced from them. It can't be undone. Your Guild
        Wars 2 account isn't affected.
      </Text>
      <PasswordField label="Password" value={password} onChangeText={setPassword} />
      {remove.isError && <Notice tone="error">{remove.error.message}</Notice>}
      <Button tone="danger" disabled={!password || remove.isPending} onPress={ask}>
        Delete account
      </Button>
    </Card>
  );
}
