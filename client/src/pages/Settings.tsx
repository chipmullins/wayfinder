import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AlertToggle } from "../components/alerts";
import { Card, Notice, PageTitle } from "../components/ui";
import { api, queryClient, setMe, useSignOut } from "../lib/api";
import { setTopBarStyle, useTopBarStyle } from "../lib/topbar";
import type { Account, User } from "../lib/types";

const signedOut = () => setMe(null);

export function Settings({ user, accounts }: { user: User; accounts: Account[] }) {
  const signOut = useSignOut();
  return (
    <>
      <PageTitle note={user.email}>Settings</PageTitle>
      <div className="grid two">
        <Card title="Connected accounts" aside={<Link to="/connect">Connect another</Link>}>
          {accounts.length ? (
            <ul className="connected">
              {accounts.map((account) => (
                <Connected key={account.id} account={account} />
              ))}
            </ul>
          ) : (
            <p className="muted">No GW2 account connected yet.</p>
          )}
        </Card>
        <TopBar />
        <Card title="News alerts">
          <p>Hear about maintenance and other news from Mistlog, even when it's closed.</p>
          <AlertToggle topic="news">Alert me about Mistlog news</AlertToggle>
        </Card>
        <Password />
        <Card title="Sign out">
          {signOut.isError && <Notice tone="error">{signOut.error.message}</Notice>}
          <button className="button" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
            Sign out
          </button>
        </Card>
        <DeleteAccount />
      </div>
    </>
  );
}

function Connected({ account }: { account: Account }) {
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => api(`/accounts/${account.id}`, "DELETE"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["accounts"] }),
  });
  return (
    <li>
      <span>
        <strong>{account.name}</strong>
        <small>{account.permissions.join(", ")}</small>
      </span>
      {asking ? (
        <span className="confirm">
          <button className="button danger small" onClick={() => remove.mutate()} disabled={remove.isPending}>
            Disconnect and delete data
          </button>
          <button className="link" onClick={() => setAsking(false)}>
            Cancel
          </button>
        </span>
      ) : (
        <button className="button small" onClick={() => setAsking(true)}>
          Disconnect
        </button>
      )}
      {remove.isError && <Notice tone="error">{remove.error.message}</Notice>}
    </li>
  );
}

function TopBar() {
  const style = useTopBarStyle();
  return (
    <Card title="Top bar">
      <fieldset className="choices">
        <legend>Show the daily reset as</legend>
        <label>
          <input type="radio" name="topbar" checked={style === "mixed"} onChange={() => setTopBarStyle("mixed")} />A
          brushstroke that wears away
        </label>
        <label>
          <input type="radio" name="topbar" checked={style === "ribbons"} onChange={() => setTopBarStyle("ribbons")} />A
          hanging ribbon, like your account name
        </label>
      </fieldset>
      <p className="muted">Saved in this browser.</p>
    </Card>
  );
}

function Password() {
  const change = useMutation({ mutationFn: (form: object) => api("/auth/password", "POST", form) });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    change.mutate(Object.fromEntries(new FormData(form)), { onSuccess: () => form.reset() });
  };
  return (
    <Card title="Change password">
      <form className="form" onSubmit={onSubmit}>
        <label>
          Current password
          <input name="currentPassword" type="password" required autoComplete="current-password" />
        </label>
        <label>
          New password
          <input
            name="newPassword"
            type="password"
            required
            minLength={10}
            maxLength={200}
            autoComplete="new-password"
          />
        </label>
        {change.isError && <Notice tone="error">{change.error.message}</Notice>}
        {change.isSuccess && <Notice>Password changed. Other devices have been signed out.</Notice>}
        <button className="button" disabled={change.isPending}>
          Change password
        </button>
      </form>
    </Card>
  );
}

function DeleteAccount() {
  const remove = useMutation({
    mutationFn: (password: string) => api("/auth/me", "DELETE", { password }),
    onSuccess: signedOut,
  });
  return (
    <Card title="Delete account">
      <p>
        This removes your Mistlog account, your API keys and everything synced from them. It can't be undone. Your Guild
        Wars 2 account isn't affected.
      </p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          remove.mutate(String(new FormData(e.currentTarget).get("password")));
        }}
      >
        <label>
          Password
          <input name="password" type="password" required autoComplete="current-password" />
        </label>
        {remove.isError && <Notice tone="error">{remove.error.message}</Notice>}
        <button className="button danger" disabled={remove.isPending}>
          Delete account
        </button>
      </form>
    </Card>
  );
}
