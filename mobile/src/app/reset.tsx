import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { MIN_PASSWORD, PasswordField } from "@/components/PasswordField";
import { Screen } from "@/components/Screen";
import { Button, Card, Field, Notice } from "@/components/ui";
import { api, endSession } from "@/lib/api";

export default function Reset() {
  const [link, setLink] = useState("");
  const [password, setPassword] = useState("");
  // The part after the # is what counts, but accept it on its own too.
  const token = link.trim().split("#").pop()!;
  const reset = useMutation({
    mutationFn: () => api("/auth/reset", "POST", { token, newPassword: password }),
    // Whoever is signed in here should start fresh with the new password.
    onSuccess: () => endSession(),
  });
  return (
    <Screen title="Choose a new password" refresh={async () => {}}>
      <Card style={{ gap: 14 }}>
        {reset.isSuccess ? (
          <>
            <Notice>Your password is changed and other devices are signed out.</Notice>
            <Button tone="primary" onPress={() => router.dismissTo("/welcome")}>
              Go to sign in
            </Button>
          </>
        ) : (
          <>
            <Field
              label="Reset link"
              hint="Paste the whole link you were sent."
              value={link}
              onChangeText={setLink}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <PasswordField fresh label="New password" value={password} onChangeText={setPassword} />
            {reset.isError && <Notice tone="error">{reset.error.message}</Notice>}
            <Button
              tone="primary"
              disabled={!token || password.length < MIN_PASSWORD || reset.isPending}
              onPress={() => reset.mutate()}
            >
              Save password
            </Button>
          </>
        )}
      </Card>
    </Screen>
  );
}
