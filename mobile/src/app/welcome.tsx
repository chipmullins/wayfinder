import { useMutation } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Platform, ScrollView, KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import signature from "@assets/signature.png";
import { Announcements } from "@/components/Announcements";
import { Disclaimer, openPrivacy } from "@/components/Credits";
import { Logo } from "@/components/icons";
import { MIN_PASSWORD, PasswordField } from "@/components/PasswordField";
import { Background } from "@/components/Screen";
import { Bold, Text } from "@/components/Text";
import { Button, Card, Field, Link, Notice, Pills } from "@/components/ui";
import { startSession } from "@/lib/api";
import { toast } from "@/lib/overlay";
import { colors } from "@/lib/theme";

const SUPPORT = "support@glofly.app";

const contactUs = () =>
  Linking.openURL(`mailto:${SUPPORT}?subject=${encodeURIComponent("Mistlog password reset")}`).catch(() =>
    toast(`Write to ${SUPPORT}`),
  );

export default function Welcome() {
  const { top, bottom } = useSafeAreaInsets();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const creating = mode === "signup";
  const submit = useMutation({
    mutationFn: () =>
      startSession(`/auth/${mode}`, {
        ...(creating ? { displayName: name.trim() } : {}),
        email: email.trim(),
        password,
      }),
  });
  const ready = email.trim() && (creating ? name.trim() && password.length >= MIN_PASSWORD : password);
  const send = () => {
    if (ready && !submit.isPending) submit.mutate();
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Background />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, paddingTop: top + 34, paddingBottom: bottom + 24, gap: 18 }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Logo size={46} />
            <View>
              <Text kind="title">Mistlog</Text>
              <Text kind="label" color="#4a3a2e">
                for Guild Wars 2
              </Text>
            </View>
          </View>
          <Text kind="title" accessibilityRole="header" style={{ fontSize: 34, lineHeight: 39 }}>
            Your whole Guild Wars 2 account, in your pocket.
          </Text>
          <Announcements />
          <Card style={{ gap: 14 }}>
            <Pills
              even
              label="Sign in or create an account"
              value={mode}
              onChange={(next) => {
                setMode(next);
                submit.reset();
              }}
              options={[
                ["signin", "Sign in"],
                ["signup", "Create account"],
              ]}
            />
            {creating && (
              <Field
                label="Name"
                value={name}
                onChangeText={setName}
                maxLength={40}
                autoComplete="nickname"
                textContentType="nickname"
              />
            )}
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="username"
            />
            <PasswordField
              key={mode}
              label="Password"
              fresh={creating}
              value={password}
              onChangeText={setPassword}
              returnKeyType="go"
              onSubmitEditing={send}
            />
            {submit.isError && <Notice tone="error">{submit.error.message}</Notice>}
            <Button tone="primary" disabled={!ready || submit.isPending} onPress={send}>
              {submit.isPending ? "One moment…" : creating ? "Create account" : "Sign in"}
            </Button>
            {creating && (
              <Text kind="small">
                By creating an account you agree to the{" "}
                <Bold
                  accessibilityRole="link"
                  color={colors.gold}
                  style={{ textDecorationLine: "underline" }}
                  onPress={openPrivacy}
                >
                  privacy policy
                </Bold>
                . Mistlog counts which screens you use, and you can turn that off in Settings.
              </Text>
            )}
            {!creating && (
              <>
                <Text kind="small">
                  Forgot your password?{" "}
                  <Bold
                    accessibilityRole="link"
                    color={colors.gold}
                    style={{ textDecorationLine: "underline" }}
                    onPress={() => void contactUs()}
                  >
                    Contact us here
                  </Bold>
                  .
                </Text>
                <Link to="/reset">I have a reset link</Link>
              </>
            )}
          </Card>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button style={{ flex: 1 }} onPress={() => router.push("/guest/events")}>
              Event timer
            </Button>
            <Button style={{ flex: 1 }} onPress={() => router.push("/guest/map")}>
              World map
            </Button>
          </View>
          <View style={styles.signed} accessible accessibilityLabel="Created by Chip Mullins">
            <Text color={colors.dark}>Created by</Text>
            <Image source={signature} style={{ width: 200, height: 72 }} contentFit="contain" />
          </View>
          <Disclaimer color="#4a2416" />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({ signed: { alignItems: "center", marginTop: 8 } });
