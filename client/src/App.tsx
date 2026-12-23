import { useMutation } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Reminders } from "./components/events";
import { HoverCardLayer } from "./components/HoverCard";
import { ErrorBoundary, Notice, useNow } from "./components/ui";
import { Loading, Logo, Wash } from "./components/Watercolor";
import { SelectedAccount, api, queryClient, serverNow, useAccounts, useMe, useSelected } from "./lib/api";
import { ago, roughly } from "./lib/format";
import type { Account, User } from "./lib/types";
import { Admin } from "./pages/Admin";
import { AdminUserPage } from "./pages/AdminUser";
import { Achievements } from "./pages/Achievements";
import { Characters } from "./pages/Characters";
import { Connect } from "./pages/Connect";
import { DailiesPage } from "./pages/Dailies";
import { Dashboard } from "./pages/Dashboard";
import { Events } from "./pages/Events";
import { GoalPage, Goals } from "./pages/Goals";
import { PlanPage } from "./pages/Plan";
import { Progress } from "./pages/Progress";
import { ResetPassword } from "./pages/ResetPassword";
import { SearchPage } from "./pages/Search";
import { Settings } from "./pages/Settings";
import { Storage } from "./pages/Storage";
import { WalletPage } from "./pages/Wallet";
import { TradingPostPage } from "./pages/TradingPost";
import { ValuePage } from "./pages/Value";
import { Weeklies } from "./pages/Weeklies";
import { Welcome } from "./pages/Welcome";

const SELECTED_KEY = "wayfinder.account";
const DAY = 86_400_000;

export function App() {
  const me = useMe();
  const { pathname } = useLocation();
  if (pathname === "/reset") return <ResetPassword />;
  if (me.isPending)
    return (
      <main className="alone">
        <Loading />
      </main>
    );
  if (me.isError)
    return (
      <main className="alone">
        <Notice tone="error">{me.error.message}</Notice>
        <button className="button" onClick={() => void me.refetch()}>
          Try again
        </button>
      </main>
    );
  const user = me.data.user;
  if (!user) {
    return (
      <Routes>
        <Route path="/events" element={<PublicShell />}>
          <Route index element={<Events />} />
        </Route>
        <Route path="*" element={<Welcome />} />
      </Routes>
    );
  }
  return <SignedIn user={user} />;
}

function SignedIn({ user }: { user: User }) {
  const accounts = useAccounts(true);
  const [selectedId, setSelectedId] = useState(() => localStorage.getItem(SELECTED_KEY));
  const account = accounts.data?.find((a) => a.id === selectedId) ?? accounts.data?.[0];
  const selected = useMemo(
    () =>
      account && {
        user,
        account,
        accounts: accounts.data!,
        select: (id: string) => {
          localStorage.setItem(SELECTED_KEY, id);
          setSelectedId(id);
        },
      },
    [user, account, accounts.data],
  );

  if (accounts.isPending)
    return (
      <main className="alone">
        <Loading />
      </main>
    );
  if (accounts.isError)
    return (
      <main className="alone">
        <Notice tone="error">{accounts.error.message}</Notice>
        <button className="button" onClick={() => void accounts.refetch()}>
          Try again
        </button>
      </main>
    );
  return (
    <SelectedAccount value={selected ?? null}>
      <Routes>
        <Route element={selected ? <Shell /> : <PublicShell user={user} />}>
          <Route path="/events" element={<Events />} />
          <Route path="/settings" element={<Settings user={user} accounts={accounts.data} />} />
          {user.isAdmin && (
            <>
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/users/:userId" element={<AdminUserPage me={user} />} />
            </>
          )}
          {selected && (
            <>
              <Route index element={<Dashboard />} />
              <Route path="/plan" element={<PlanPage />} />
              <Route path="/dailies" element={<DailiesPage />} />
              <Route path="/weeklies" element={<Weeklies />} />
              <Route path="/characters/:name?" element={<Characters />} />
              <Route path="/achievements/:view?" element={<Achievements />} />
              <Route path="/storage" element={<Storage />} />
              <Route path="/wallet" element={<WalletPage />} />
              <Route path="/value" element={<ValuePage />} />
              <Route path="/trading-post" element={<TradingPostPage />} />
              <Route path="/progress" element={<Progress />} />
              <Route path="/goals" element={<Goals />} />
              <Route path="/goals/:goalId" element={<GoalPage />} />
              <Route path="/search" element={<SearchPage />} />
            </>
          )}
        </Route>
        <Route path="/connect" element={<Connect first={!selected} />} />
        <Route path="*" element={<Navigate to={selected ? "/" : "/connect"} replace />} />
      </Routes>
    </SelectedAccount>
  );
}

const NAV = [
  ["/", "Dashboard"],
  ["/plan", "What now?"],
  ["/goals", "Goals"],
  ["/events", "Event timer"],
  ["/dailies", "Dailies"],
  ["/weeklies", "Weeklies"],
  ["/characters", "Characters"],
  ["/achievements", "Achievements"],
  ["/storage", "Bank & storage"],
  ["/wallet", "Wallet"],
  ["/value", "Account value"],
  ["/trading-post", "Trading Post"],
  ["/progress", "Progress"],
] as const;

function Shell() {
  const { user, account, accounts, select } = useSelected();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="page">
      <Wash />
      <header className="top">
        <Link to="/" aria-label="Mistlog for Guild Wars 2, dashboard">
          <Logo />
        </Link>
        <Search />
        <div className="top-status">
          <ResetClock />
          <SyncButton account={account} />
          {accounts.length > 1 && (
            <select aria-label="GW2 account" value={account.id} onChange={(e) => select(e.target.value)}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>
      <div className="columns">
        <nav aria-label="Main">
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"}>
              {label}
            </NavLink>
          ))}
          <NavLink to="/settings">Settings</NavLink>
          {user.isAdmin && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <main>
          {account.keyInvalid && (
            <Notice>
              The GW2 API turned down the key for {account.name}. If you deleted it,{" "}
              <Link to="/connect">connect a new one</Link>. Otherwise Mistlog will try it again within the hour.
            </Notice>
          )}
          <ErrorBoundary key={pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
      </div>
      <Footer />
      <Reminders />
      <HoverCardLayer />
    </div>
  );
}

function PublicShell({ user }: { user?: User }) {
  return (
    <div className="page">
      <Wash />
      <header className="top">
        <Link to="/" aria-label="Mistlog for Guild Wars 2, home">
          <Logo />
        </Link>
        <div className="top-status">
          <ResetClock />
          {user?.isAdmin && (
            <Link className="button" to="/admin">
              Admin
            </Link>
          )}
          <Link className="button primary" to={user ? "/connect" : "/"}>
            {user ? "Connect your GW2 account" : "Sign in"}
          </Link>
        </div>
      </header>
      <div className="columns single">
        <main>
          <Outlet />
        </main>
      </div>
      <Footer />
      {user && <Reminders />}
      <HoverCardLayer />
    </div>
  );
}

export const Footer = () => (
  <footer className="footer">
    <p>
      Mistlog is a free fan project. It isn't affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its icons
      and all game content belong to ArenaNet, LLC.
    </p>
    <p>
      Event times follow the{" "}
      <a href="https://wiki.guildwars2.com/wiki/Event_timers" target="_blank" rel="noreferrer">
        Guild Wars 2 Wiki's event timers
      </a>
      . Mystic Forge recipes and vendor prices come from the{" "}
      <a href="https://wiki.guildwars2.com/wiki/Main_Page" target="_blank" rel="noreferrer">
        wiki
      </a>{" "}
      too.
    </p>
  </footer>
);

function ResetClock() {
  const now = useNow(30_000);
  return <span className="status">Daily reset in {roughly((Math.floor(now / DAY) + 1) * DAY - now)}</span>;
}

function SyncButton({ account }: { account: Account }) {
  useNow(30_000);
  const sync = useMutation({
    mutationFn: () => api(`/accounts/${account.id}/sync`, "POST"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["accounts"] }),
  });
  return (
    <button
      className="status sync"
      disabled={sync.isPending}
      title={`Sync ${account.name}`}
      onClick={() => sync.mutate()}
    >
      {sync.isPending
        ? "Syncing…"
        : sync.isError
          ? "Sync failed, try again"
          : `${account.name}, ${ago(account.lastSyncedAt, serverNow())}`}
    </button>
  );
}

function Search() {
  const navigate = useNavigate();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const query = String(new FormData(e.currentTarget).get("q")).trim();
    if (query) navigate(`/search?q=${encodeURIComponent(query)}`);
  };
  return (
    <form className="search" role="search" onSubmit={submit}>
      <input
        name="q"
        type="search"
        maxLength={80}
        aria-label="Search your items and achievements"
        placeholder="Search your items and achievements"
      />
    </form>
  );
}
