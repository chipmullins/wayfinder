import { useMutation } from "@tanstack/react-query";
import { useContext, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { Notice } from "../components/ui";
import { Landscape, Logo } from "../components/Watercolor";
import { SelectedAccount, api, queryClient } from "../lib/api";
import type { Account } from "../lib/types";

const PERMISSIONS = [
  ["account", "name and basics"],
  ["characters", "your characters"],
  ["inventories", "bags, bank and materials"],
  ["progression", "achievements and dailies"],
  ["wallet", "currencies"],
  ["builds", "skills, traits and gear"],
  ["tradingpost", "your orders and sales"],
];

export function Connect({ first }: { first: boolean }) {
  const selected = useContext(SelectedAccount);
  const [finished, setFinished] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const finish = async () => {
    await queryClient.invalidateQueries({ queryKey: ["accounts"] });
    setFinished(true);
  };
  const connect = useMutation({
    mutationFn: (key: string) => api<{ account: Account }>("/accounts", "POST", { key }),
    onSuccess: async ({ account }) => {
      selected?.select(account.id);
      const absent = PERMISSIONS.map(([name]) => name!).filter((name) => !account.permissions.includes(name));
      if (absent.length) setMissing(absent);
      else await finish();
    },
  });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMissing([]);
    connect.mutate(String(new FormData(e.currentTarget).get("key")).trim());
  };
  // Wait until the new account has arrived, or the dashboard would send us straight back.
  if (finished && !first) return <Navigate to="/" replace />;
  return (
    <div className="split">
      <section className="hero">
        <Landscape />
        <Logo />
        <h1>Bring your characters in.</h1>
        <p>An API key lets Mistlog read your account. It can't change anything, and you can delete it at any time.</p>
      </section>
      <main className="split-form">
        <h2>Connect your Guild Wars 2 account</h2>
        <ol>
          <li>
            Open{" "}
            <a href="https://account.arena.net/applications" target="_blank" rel="noreferrer">
              your ArenaNet applications page
            </a>
            .
          </li>
          <li>Choose New Key and name it Mistlog.</li>
          <li>Tick the permissions below, then create the key and paste it here.</li>
        </ol>
        <dl className="permissions">
          {PERMISSIONS.map(([name, use]) => (
            <div key={name} className={missing.includes(name!) ? "missing" : ""}>
              <dt>{name}</dt>
              <dd>{use}</dd>
            </div>
          ))}
        </dl>
        <form className="form" onSubmit={onSubmit}>
          <label>
            API key
            <input name="key" required autoComplete="off" spellCheck={false} className="key" />
          </label>
          {connect.isError && <Notice tone="error">{connect.error.message}</Notice>}
          {missing.length > 0 && (
            <Notice>
              Connected, but the key is missing {missing.join(", ")}, so some pages will be empty. Paste a new key to
              fix that, or{" "}
              <button type="button" className="link" onClick={() => void finish()}>
                continue anyway
              </button>
              .
            </Notice>
          )}
          <button className="button primary" disabled={connect.isPending}>
            {connect.isPending ? "Reading your account…" : "Connect account"}
          </button>
          <small>Mistlog encrypts your key and only ever sends it to the official GW2 API.</small>
        </form>
        <p className="form-foot">
          <Link to="/events">Event timer</Link>
          {first ? <Link to="/settings">Settings and sign out</Link> : <Link to="/">Back to the dashboard</Link>}
        </p>
      </main>
    </div>
  );
}
