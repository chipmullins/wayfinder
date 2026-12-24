import { useMutation } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router, useLocalSearchParams } from "expo-router";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { ago, date, dateTime, number, since } from "@shared/format";
import type { AdminUser } from "@shared/types";
import { AdminLog, reloadAdmin, useAdmin } from "@/components/admin/shared";
import { PasswordField } from "@/components/PasswordField";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { Button, Card, Facts, Loaded, Muted, Notice, Row, Tag } from "@/components/ui";
import { api, serverNow, useMe } from "@/lib/api";
import { toast } from "@/lib/overlay";
import { colors } from "@/lib/theme";

export default function User() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useAdmin<{ user: AdminUser }>(`/users/${id}`);
  const user = query.data?.user;
  const isMe = useMe().data?.user?.id === id;
  return (
    <Screen title={user?.displayName ?? "User"} note={user?.email} refresh={reloadAdmin}>
      <Loaded query={query}>
        {({ user }) => (
          <>
            {user.suspendedAt && (
              <Card>
                <Notice>
                  Suspended since {dateTime(user.suspendedAt)}. They can't sign in, but their data is kept.
                </Notice>
              </Card>
            )}
            <Card title="Account">
              <Facts
                facts={[
                  ["Joined", date(user.createdAt)],
                  ["Last seen", since(user.lastSeenAt, serverNow())],
                  ["Signed-in devices", number(user.sessions)],
                  ["Role", user.isSuperAdmin ? "Super admin" : user.isAdmin ? "Admin" : "Player"],
                ]}
              />
            </Card>
            <Card title="GW2 accounts">
              {user.gw2Accounts.length ? (
                <View>
                  {user.gw2Accounts.map((account, i) => (
                    <Row
                      key={account.id}
                      last={i === user.gw2Accounts.length - 1}
                      right={
                        account.keyInvalid ? (
                          <Tag bad>Key rejected</Tag>
                        ) : (
                          <Text kind="small">{ago(account.lastSyncedAt, serverNow())}</Text>
                        )
                      }
                    >
                      <Text kind="strong">{account.name}</Text>
                      <Text kind="small">{account.permissions.join(", ")}</Text>
                    </Row>
                  ))}
                </View>
              ) : (
                <Muted>No GW2 account connected.</Muted>
              )}
            </Card>
            <Card title="Manage" style={{ gap: 16 }}>
              {isMe ? (
                <Text>This is your own account. Change your password in Settings.</Text>
              ) : user.canManage || user.canChangeRole ? (
                <Actions user={user} />
              ) : (
                <Text>
                  {user.isSuperAdmin
                    ? "Super admins can only be changed from the server."
                    : "Only super admins can manage other admins."}
                </Text>
              )}
            </Card>
            <Card title="Admin activity">
              <AdminLog entries={user.log} />
            </Card>
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Actions({ user }: { user: AdminUser }) {
  const path = `/admin/users/${user.id}`;
  return (
    <>
      {user.canManage && (
        <>
          <ResetLink user={user} />
          <Action label="Sign out everywhere" run={() => api(`${path}/sign-out`, "POST")}>
            Ends every session. They can sign in again with their password.
          </Action>
          <Action
            key={String(user.suspended)}
            label={user.suspended ? "Lift suspension" : "Suspend"}
            run={() => api(`${path}/suspended`, "PUT", { suspended: !user.suspended })}
          >
            {user.suspended
              ? "Lets them sign in again."
              : "Signs them out and blocks sign-in. Their data is kept and you can undo it."}
          </Action>
        </>
      )}
      {user.canChangeRole && (user.isAdmin || !user.suspended) && (
        <Action
          label={user.isAdmin ? "Remove admin role" : "Make admin"}
          needsPassword
          run={(password) => api(`${path}/admin`, "PUT", { isAdmin: !user.isAdmin, password })}
        >
          {user.isAdmin
            ? "Turns them back into a regular player."
            : "Gives them this admin panel, including deleting players. Only super admins can manage admins."}
        </Action>
      )}
      {user.canManage && (
        <Action
          label="Delete user"
          danger
          needsPassword
          run={(password) => api(path, "DELETE", { password })}
          onDone={() => {
            router.back();
            void reloadAdmin();
          }}
        >
          Removes their Mistlog account, API keys and synced data. This can't be undone.
        </Action>
      )}
    </>
  );
}

/** A button that asks before it runs, with a password for the riskier ones. */
function Action({
  label,
  children,
  run,
  onDone = reloadAdmin,
  needsPassword = false,
  danger = false,
}: {
  label: string;
  children: ReactNode;
  run(password: string): Promise<unknown>;
  onDone?(): unknown;
  needsPassword?: boolean;
  danger?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const action = useMutation({
    mutationFn: () => run(password),
    onSuccess: () => {
      setAsking(false);
      setPassword("");
      return onDone();
    },
  });
  const tone = danger ? "danger" : "plain";
  return (
    <View style={{ gap: 9, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <Text>{children}</Text>
      {asking ? (
        <>
          {needsPassword && <PasswordField label="Your password" value={password} onChangeText={setPassword} />}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button
              style={{ flex: 1 }}
              onPress={() => {
                setAsking(false);
                setPassword("");
                action.reset();
              }}
            >
              Cancel
            </Button>
            <Button
              style={{ flex: 1.6 }}
              tone={tone}
              disabled={action.isPending || (needsPassword && !password)}
              onPress={() => action.mutate()}
            >
              {needsPassword ? label : `Yes, ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
            </Button>
          </View>
        </>
      ) : (
        <Button
          tone={tone}
          onPress={() => {
            action.reset();
            setAsking(true);
          }}
        >
          {label}
        </Button>
      )}
      {action.isError && <Notice tone="error">{action.error.message}</Notice>}
      {action.isSuccess && !asking && <Text kind="small">Done.</Text>}
    </View>
  );
}

function ResetLink({ user }: { user: AdminUser }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  if (link)
    return (
      <View style={{ gap: 9 }}>
        <Text>
          Send this link to {user.displayName}. It works once, until {dateTime(link.expiresAt)}, and won't be shown
          again.
        </Text>
        <Text kind="small" selectable>
          {link.url}
        </Text>
        <Button tone="primary" onPress={() => void Clipboard.setStringAsync(link.url).then(() => toast("Copied."))}>
          Copy link
        </Button>
        <Notice>Anyone with this link can take over the account, so make sure it's really them asking.</Notice>
      </View>
    );
  return (
    <Action
      label="Create reset link"
      needsPassword
      run={async (password) => setLink(await api(`/admin/users/${user.id}/reset-link`, "POST", { password }))}
    >
      {user.resetLinkExpiresAt
        ? `A reset link is open until ${dateTime(user.resetLinkExpiresAt)}. A new one replaces it.`
        : "Makes a one-time link to choose a new password. Their old password keeps working until they use it."}
    </Action>
  );
}
