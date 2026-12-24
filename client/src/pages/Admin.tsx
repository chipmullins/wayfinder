import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { AdminLog, SignupChart } from "../components/admin";
import { Card, Loaded, PageTitle, Pills } from "../components/ui";
import { api, serverNow } from "../lib/api";
import { date, number, since } from "../lib/format";
import type { AdminLogEntry, AdminStats, AdminUserRow } from "../lib/types";
import { AnnouncementsTab } from "./AdminAnnouncements";
import { Analytics } from "./AdminAnalytics";

const TABS = {
  overview: ["Overview", Overview],
  analytics: ["Analytics", Analytics],
  announcements: ["Announcements", AnnouncementsTab],
  users: ["Users", Users],
  activity: ["Activity", Activity],
} as const;

export function Admin() {
  const { tab = "overview" } = useParams();
  const [, Tab] = TABS[tab as keyof typeof TABS] ?? TABS.overview;
  return (
    <>
      <PageTitle>Admin</PageTitle>
      <nav className="admin-tabs" aria-label="Admin">
        {Object.entries(TABS).map(([key, [label]]) => (
          <NavLink key={key} to={key === "overview" ? "/admin" : `/admin/${key}`} end>
            {label}
          </NavLink>
        ))}
      </nav>
      <Tab />
    </>
  );
}

function Overview() {
  const stats = useQuery({
    queryKey: ["admin", "stats"],
    queryFn: () => api<AdminStats>("/admin/stats"),
    staleTime: 0,
    refetchInterval: 60_000,
  });
  return <Loaded query={stats}>{(data) => <Stats stats={data} />}</Loaded>;
}

function Activity() {
  const log = useQuery({
    queryKey: ["admin", "log"],
    queryFn: () => api<{ log: AdminLogEntry[] }>("/admin/log"),
    staleTime: 0,
  });
  return (
    <Card title="Admin activity">
      <Loaded query={log}>{(data) => <AdminLog entries={data.log} />}</Loaded>
    </Card>
  );
}

function Stats({ stats: { users, active, signups, sync, databaseBytes } }: { stats: AdminStats }) {
  return (
    <>
      <dl className="stats">
        <div>
          <dt>Accounts</dt>
          <dd>
            {number(users.total)}
            <small>{number(users.newWeek)} new this week</small>
          </dd>
        </div>
        <div>
          <dt>Online now</dt>
          <dd>{number(active.online)}</dd>
        </div>
        <div>
          <dt>Active in 24 hours</dt>
          <dd>{number(active.day)}</dd>
        </div>
        <div>
          <dt>Active in 7 days</dt>
          <dd>{number(active.week)}</dd>
        </div>
        <div>
          <dt>Active in 30 days</dt>
          <dd>{number(active.month)}</dd>
        </div>
      </dl>
      <div className="grid two">
        <Card
          title="Sign-ups in the last 30 days"
          aside={<strong>{number(signups.reduce((sum, s) => sum + s.count, 0))}</strong>}
        >
          <SignupChart signups={signups} />
        </Card>
        <Card title="GW2 accounts and syncing">
          <dl className="facts">
            <div>
              <dt>GW2 accounts</dt>
              <dd>{number(sync.connected)}</dd>
            </div>
            <div>
              <dt>Users with one</dt>
              <dd>
                {number(users.withAccount)} of {number(users.total)}
              </dd>
            </div>
            <div>
              <dt>Rejected keys</dt>
              <dd>{number(sync.badKeys)}</dd>
            </div>
            <div>
              <dt>Suspended users</dt>
              <dd>{number(users.suspended)}</dd>
            </div>
            <div>
              <dt>Database size</dt>
              <dd>{number(Math.round(databaseBytes / 1_048_576))} MB</dd>
            </div>
          </dl>
          {sync.failing.length ? (
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Sync problem</th>
                    <th>GW2 API said</th>
                    <th>Accounts</th>
                  </tr>
                </thead>
                <tbody>
                  {sync.failing.map((f) => (
                    <tr key={f.kind + f.error}>
                      <td>{f.kind}</td>
                      <td>{f.error}</td>
                      <td>{number(f.accounts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">No sync problems right now.</p>
          )}
        </Card>
      </div>
    </>
  );
}

type Filter = "all" | "active" | "unconnected" | "suspended" | "admins";

function Users() {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);
  const params = new URLSearchParams({ q, filter, sort, page: String(page) });
  const query = useQuery({
    queryKey: ["admin", "users", String(params)],
    queryFn: () => api<{ total: number; pages: number; users: AdminUserRow[] }>(`/admin/users?${params}`),
    staleTime: 0,
    placeholderData: keepPreviousData,
  });
  return (
    <Card
      title="Users"
      aside={
        query.data && (
          <small>
            {number(query.data.total)} {query.data.total === 1 ? "user" : "users"}
          </small>
        )
      }
    >
      <div className="user-tools">
        <input
          type="search"
          maxLength={100}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-label="Search users"
          placeholder="Name, email or GW2 account"
        />
        <Pills
          label="Show"
          value={filter}
          onChange={(next) => {
            setFilter(next);
            setPage(1);
          }}
          options={[
            ["all", "All"],
            ["active", "Active this week"],
            ["unconnected", "No GW2 account"],
            ["suspended", "Suspended"],
            ["admins", "Admins"],
          ]}
        />
        <select
          aria-label="Sort by"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option value="newest">Newest first</option>
          <option value="seen">Last seen</option>
          <option value="name">Name</option>
        </select>
      </div>
      <Loaded query={query}>
        {({ users, pages }) =>
          users.length ? (
            <>
              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>GW2 accounts</th>
                      <th>Joined</th>
                      <th>Last seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <Link to={`/admin/users/${user.id}`}>
                            <strong>{user.displayName}</strong>
                          </Link>
                          {user.isAdmin && <span className="tag">{user.isSuperAdmin ? "Super admin" : "Admin"}</span>}
                          {user.suspended && <span className="tag bad">Suspended</span>}
                          <small>{user.email}</small>
                        </td>
                        <td>{user.gw2Accounts.join(", ") || <span className="muted">None</span>}</td>
                        <td className="nowrap">{date(user.createdAt)}</td>
                        <td className="nowrap">{since(user.lastSeenAt, serverNow())}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pages > 1 && (
                <div className="pager">
                  <button className="button small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                    Previous
                  </button>
                  <span>
                    Page {page} of {pages}
                  </span>
                  <button className="button small" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                    Next
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="muted">No users match.</p>
          )
        }
      </Loaded>
    </Card>
  );
}
