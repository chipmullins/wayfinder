import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AdminLog } from "../components/admin";
import { Card, Loaded, Notice, PageTitle } from "../components/ui";
import { api, queryClient, serverNow } from "../lib/api";
import { ago, date, dateTime, number, since } from "../lib/format";
import type { AdminUser, User } from "../lib/types";

export function AdminUserPage({ me }: { me: User }) {
  const { userId } = useParams();
  const query = useQuery({
    queryKey: ["admin", "user", userId],
    queryFn: () => api<{ user: AdminUser }>(`/admin/users/${userId}`),
    staleTime: 0,
  });
  return (
    <>
      <Link to="/admin/users">Back to all users</Link>
      <Loaded query={query}>{({ user }) => <Details key={user.id} user={user} isMe={user.id === me.id} />}</Loaded>
    </>
  );
}

function Details({ user, isMe }: { user: AdminUser; isMe: boolean }) {
  return (
    <>
      <PageTitle note={user.email}>{user.displayName}</PageTitle>
      {user.suspendedAt && (
        <Notice>Suspended since {dateTime(user.suspendedAt)}. They can't sign in, but their data is kept.</Notice>
      )}
      <div className="grid two">
        <div className="stack">
          <Card title="Account">
            <dl className="facts">
              <div>
                <dt>Joined</dt>
                <dd>{date(user.createdAt)}</dd>
              </div>
              <div>
                <dt>Last seen</dt>
                <dd>{since(user.lastSeenAt, serverNow())}</dd>
              </div>
              <div>
                <dt>Signed-in devices</dt>
                <dd>{number(user.sessions)}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>{user.isSuperAdmin ? "Super admin" : user.isAdmin ? "Admin" : "Player"}</dd>
              </div>
            </dl>
          </Card>
          <Card title="GW2 accounts">
            {user.gw2Accounts.length ? (
              <ul className="connected">
                {user.gw2Accounts.map((account) => (
                  <li key={account.id}>
                    <span>
                      <strong>{account.name}</strong>
                      <small>{account.permissions.join(", ")}</small>
                    </span>
                    {account.keyInvalid ? (
                      <span className="tag bad">Key rejected</span>
                    ) : (
                      <small>{ago(account.lastSyncedAt, serverNow())}</small>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No GW2 account connected.</p>
            )}
          </Card>
          <Card title="Admin activity">
            <AdminLog entries={user.log} />
          </Card>
        </div>
        <Card title="Manage">
          {isMe ? (
            <p>
              This is your own account. Change your password in <Link to="/settings">Settings</Link>.
            </p>
          ) : !user.canManage && !user.canChangeRole ? (
            <p>
              {user.isSuperAdmin
                ? "Super admins can only be changed from the server."
                : "Only super admins can manage other admins."}
            </p>
          ) : (
            <Actions user={user} />
          )}
        </Card>
      </div>
    </>
  );
}

function Actions({ user }: { user: AdminUser }) {
  const navigate = useNavigate();
  const path = `/admin/users/${user.id}`;
  return (
    <ul className="admin-actions">
      {user.canManage && (
        <>
          <ResetLink user={user} />
          <Action label="Sign out everywhere" run={() => api(`${path}/sign-out`, "POST")}>
            Ends every session. They can sign in again with their password.
          </Action>
          <Action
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
          onDone={() => navigate("/admin/users", { replace: true })}
        >
          Removes their Mistlog account, API keys and synced data. This can't be undone.
        </Action>
      )}
    </ul>
  );
}

const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

/** A button that asks before it runs, with a password for the riskier ones. */
function Action({
  label,
  children,
  run,
  onDone = refresh,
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
  const action = useMutation({
    mutationFn: run,
    onSuccess: () => {
      setAsking(false);
      return onDone();
    },
  });
  const style = danger ? "button danger" : "button";
  return (
    <li>
      <p>{children}</p>
      {asking ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            action.mutate(String(new FormData(e.currentTarget).get("password") ?? ""));
          }}
        >
          {needsPassword && (
            <label>
              Your password
              <input
                name="password"
                type="password"
                required
                autoFocus
                maxLength={200}
                autoComplete="current-password"
              />
            </label>
          )}
          <div className="form-foot">
            <button className={style} disabled={action.isPending}>
              {needsPassword ? label : `Yes, ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
            </button>
            <button
              type="button"
              className="link"
              onClick={() => {
                setAsking(false);
                action.reset();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          className={style}
          onClick={() => {
            action.reset();
            setAsking(true);
          }}
        >
          {label}
        </button>
      )}
      {action.isError && <Notice tone="error">{action.error.message}</Notice>}
      {action.isSuccess && !asking && <small role="status">Done.</small>}
    </li>
  );
}

function ResetLink({ user }: { user: AdminUser }) {
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);
  if (link) {
    return (
      <li>
        <p>
          Send this link to {user.displayName}. It works once, until {dateTime(link.expiresAt)}, and won't be shown
          again.
        </p>
        <div className="reset-link">
          <input readOnly value={link.url} aria-label="Password reset link" onFocus={(e) => e.currentTarget.select()} />
          <button
            className="button"
            onClick={() => void navigator.clipboard.writeText(link.url).then(() => setCopied(true))}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <Notice>Anyone with this link can take over the account, so make sure it's really them asking.</Notice>
      </li>
    );
  }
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
