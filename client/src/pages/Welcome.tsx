import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Footer } from "../App";
import { Notice, Pills } from "../components/ui";
import { Logo } from "../components/Logo";
import signature from "../assets/signature.svg";
import { api, setMe } from "../lib/api";
import type { User } from "../lib/types";

export function Welcome() {
  const [mode, setMode] = useState<"signup" | "signin">("signin");
  const navigate = useNavigate();
  const submit = useMutation({
    mutationFn: (form: Record<string, FormDataEntryValue>) => api<{ user: User }>(`/auth/${mode}`, "POST", form),
    onSuccess: ({ user }) => {
      setMe(user);
      navigate(mode === "signup" ? "/connect" : "/", { replace: true });
    },
  });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    submit.mutate(Object.fromEntries(new FormData(e.currentTarget)));
  };
  const creating = mode === "signup";
  return (
    <div className="split signed">
      <section className="hero">
        <Logo />
        <h1>Your whole Guild Wars 2 account, on one page.</h1>
        <p>See your characters, gear, bags, bank, wallet and achievements, and what's left to do today.</p>
        <Link className="button" to="/events">
          Open the event timer
        </Link>
      </section>
      <main className="split-form">
        <Pills
          label="Sign in or sign up"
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
        <h2>{creating ? "Create your Mistlog account" : "Sign in to Mistlog"}</h2>
        <form onSubmit={onSubmit} className="form">
          {creating && (
            <label>
              Name
              <input name="displayName" required maxLength={40} autoComplete="nickname" />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required autoComplete="email" />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              required
              minLength={creating ? 10 : 1}
              maxLength={200}
              autoComplete={creating ? "new-password" : "current-password"}
              aria-describedby={creating ? "password-hint" : undefined}
            />
            {creating && (
              <small id="password-hint">At least 10 characters. Don't reuse your Guild Wars 2 password.</small>
            )}
          </label>
          {submit.isError && <Notice tone="error">{submit.error.message}</Notice>}
          <button className="button primary" disabled={submit.isPending}>
            {submit.isPending ? "One moment…" : creating ? "Create account" : "Sign in"}
          </button>
          {creating && (
            <small>
              By creating an account you accept the <Link to="/privacy">privacy policy</Link>.
            </small>
          )}
          {!creating && (
            <small>
              Forgot your password?{" "}
              <a href="mailto:support@glofly.app?subject=Mistlog%20password%20reset">Contact us here</a>.
            </small>
          )}
        </form>
        <Footer />
      </main>
      <p className="signature">
        Created by <img src={signature} alt="Chip Mullins" width="434" height="157" />
      </p>
    </div>
  );
}
