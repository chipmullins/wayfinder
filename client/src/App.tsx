import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Announcements } from "./components/announcements";
import { Reminders } from "./components/events";
import { HoverCardLayer } from "./components/HoverCard";
import { AccountMenu, ResetClock, SettingsLink } from "./components/TopBar";
import { ErrorBoundary, Notice } from "./components/ui";
import { Loading, Logo } from "./components/Logo";
import { SelectedAccount, useAccounts, useMe, useSelected } from "./lib/api";
import type { User } from "./lib/types";
import { pageFor, usePageViews } from "./lib/usage";
import { Admin } from "./pages/Admin";
import { AdminUserPage } from "./pages/AdminUser";
import { Achievements } from "./pages/Achievements";
import { Birthdays } from "./pages/Birthdays";
import { Characters } from "./pages/Characters";
import { Connect } from "./pages/Connect";
import { DailiesPage } from "./pages/Dailies";
import { Dashboard } from "./pages/Dashboard";
import { Events } from "./pages/Events";
import { GoalPage, Goals } from "./pages/Goals";
import { MapPage } from "./pages/Map";
import { PlanPage } from "./pages/Plan";
import { Privacy } from "./pages/Privacy";
import { Progress } from "./pages/Progress";
import { ResetPassword } from "./pages/ResetPassword";
import { RaidsDungeons } from "./pages/RaidsDungeons";
import { SearchPage } from "./pages/Search";
import { Settings } from "./pages/Settings";
import { Storage } from "./pages/Storage";
import { WalletPage } from "./pages/Wallet";
import { TradingPostPage } from "./pages/TradingPost";
import { ValuePage } from "./pages/Value";
import { Weeklies } from "./pages/Weeklies";
import { Welcome } from "./pages/Welcome";

const SELECTED_KEY = "wayfinder.account";

export function App() {
  const me = useMe();
  const { pathname } = useLocation();
  usePageViews(me.isSuccess ? pageFor(pathname, Boolean(me.data.user)) : null);
  return (
    <>
      {me.isSuccess && <Announcements signedIn={Boolean(me.data.user)} />}
      <Site />
    </>
  );
}

function Site() {
  const me = useMe();
  const { pathname } = useLocation();
  if (pathname === "/reset") return <ResetPassword />;
  if (pathname === "/privacy") return <Privacy />;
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
        <Route path="/map" element={<PublicShell />}>
          <Route index element={<MapPage />} />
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
          <Route path="/map" element={<MapPage />} />
          <Route path="/settings" element={<Settings user={user} accounts={accounts.data} />} />
          {user.isAdmin && (
            <>
              <Route path="/admin/:tab?" element={<Admin />} />
              <Route path="/admin/users/:userId" element={<AdminUserPage me={user} />} />
            </>
          )}
          {selected && (
            <>
              <Route index element={<Dashboard />} />
              <Route path="/plan" element={<PlanPage />} />
              <Route path="/dailies" element={<DailiesPage />} />
              <Route path="/weeklies" element={<Weeklies />} />
              <Route path="/raids-dungeons" element={<RaidsDungeons />} />
              <Route path="/characters/:name?" element={<Characters />} />
              <Route path="/birthdays" element={<Birthdays />} />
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
  ["/goals", "Goals"],
  ["/events", "Event timer"],
  ["/map", "World map"],
  ["/dailies", "Dailies"],
  ["/weeklies", "Weeklies"],
  ["/raids-dungeons", "Raids & dungeons"],
  ["/characters", "Characters"],
  ["/achievements", "Achievements"],
  ["/storage", "Bank & storage"],
  ["/wallet", "Wallet"],
  ["/value", "Account value"],
  ["/trading-post", "Trading Post"],
  ["/progress", "Progress"],
] as const;

/** Pages without a link of their own light up the one they open from. */
const OPENED_FROM: Record<string, string> = { "/plan": "/", "/birthdays": "/characters" };

function Shell() {
  const { user, account } = useSelected();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="page">
      <header className="top">
        <Link to="/" aria-label="Mistlog for Guild Wars 2, dashboard">
          <Logo />
        </Link>
        <Search />
        <div className="top-status">
          <ResetClock />
          <AccountMenu />
        </div>
        <SettingsLink />
      </header>
      <div className="columns">
        <nav aria-label="Main">
          {NAV.map(([to, label]) => (
            <NavLink key={to} to={to} end={to === "/"} className={OPENED_FROM[pathname] === to ? "active" : undefined}>
              {label}
            </NavLink>
          ))}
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
      Mistlog is a free fan project. It isn't affiliated with or endorsed by ArenaNet or NCSOFT. Guild Wars 2, its
      icons, the world map, the desert background and all game content belong to ArenaNet, LLC.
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
    <p>
      Mistlog counts which pages get used, to see what's worth working on. It has no ads or outside trackers, and
      doesn't share this with anyone. <Link to="/privacy">Privacy policy</Link>
    </p>
  </footer>
);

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
