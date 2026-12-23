import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Notice, PageTitle } from "../components/ui";
import { Logo, Wash } from "../components/Watercolor";
import { api, setMe } from "../lib/api";

export function ResetPassword() {
  const [token] = useState(() => location.hash.slice(1));
  const reset = useMutation({
    mutationFn: async (newPassword: string) => {
      await api("/auth/reset", "POST", { token, newPassword });
      // Whoever is signed in here should start fresh with the new password.
      await api("/auth/signout", "POST");
    },
    onSuccess: () => setMe(null),
  });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    reset.mutate(String(new FormData(e.currentTarget).get("newPassword")));
  };
  return (
    <div className="page">
      <Wash />
      <main className="alone card">
        <Logo />
        <PageTitle>Choose a new password</PageTitle>
        {reset.isSuccess ? (
          <>
            <Notice>Your password is changed and other devices are signed out.</Notice>
            <Link className="button primary" to="/">
              Go to sign in
            </Link>
          </>
        ) : token ? (
          <form className="form" onSubmit={onSubmit}>
            <label>
              New password
              <input
                name="newPassword"
                type="password"
                required
                minLength={10}
                maxLength={200}
                autoComplete="new-password"
                aria-describedby="password-hint"
              />
              <small id="password-hint">At least 10 characters. Don't reuse your Guild Wars 2 password.</small>
            </label>
            {reset.isError && <Notice tone="error">{reset.error.message}</Notice>}
            <button className="button primary" disabled={reset.isPending}>
              Save password
            </button>
          </form>
        ) : (
          <Notice tone="error">This link is incomplete. Copy the whole link and try again.</Notice>
        )}
      </main>
    </div>
  );
}
