import { Prisma, type User } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";

const DAY = 86_400_000;
const PAGE_SIZE = 25;
const CHART_DAYS = 30;
// lastSeenAt is updated about once a minute while the site is open.
const ONLINE = 5 * 60_000;

export const FILTERS = ["all", "active", "unconnected", "suspended", "admins"] as const;
export const SORTS = ["newest", "seen", "name"] as const;

const row = (user: User) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  createdAt: user.createdAt,
  lastSeenAt: user.lastSeenAt,
  isAdmin: user.isAdmin,
  isSuperAdmin: user.isSuperAdmin,
  suspended: user.suspendedAt !== null,
});

export async function stats(now = Date.now()) {
  const since = (ms: number) => new Date(now - ms);
  const seen = (ms: number) => db.user.count({ where: { lastSeenAt: { gt: since(ms) } } });
  const joined = (ms: number) => db.user.count({ where: { createdAt: { gt: since(ms) } } });
  const firstDay = Math.floor(now / DAY) * DAY - (CHART_DAYS - 1) * DAY;
  const [
    total,
    suspended,
    withAccount,
    online,
    day,
    week,
    month,
    newWeek,
    newMonth,
    signups,
    connected,
    badKeys,
    failing,
    size,
  ] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { suspendedAt: { not: null } } }),
    db.user.count({ where: { gw2Accounts: { some: {} } } }),
    seen(ONLINE),
    seen(DAY),
    seen(7 * DAY),
    seen(30 * DAY),
    joined(7 * DAY),
    joined(30 * DAY),
    db.$queryRaw<{ day: string; count: number }[]>(Prisma.sql`
      SELECT to_char("createdAt", 'YYYY-MM-DD') AS "day", count(*)::int AS "count" FROM "User"
      WHERE "createdAt" >= ${new Date(firstDay)} GROUP BY 1`),
    db.gw2Account.count(),
    db.gw2Account.count({ where: { keyInvalid: true } }),
    // A missing permission is the player's choice, not a fault.
    db.snapshot.groupBy({
      by: ["kind", "error"],
      where: { error: { not: null }, NOT: { error: { startsWith: "permission:" } }, account: { keyInvalid: false } },
      _count: true,
      orderBy: { _count: { kind: "desc" } },
      take: 10,
    }),
    db.$queryRaw<{ bytes: number }[]>(Prisma.sql`SELECT pg_database_size(current_database())::float8 AS "bytes"`),
  ]);
  const byDay = new Map(signups.map((s) => [s.day, s.count]));
  return {
    users: { total, suspended, withAccount, newWeek, newMonth },
    active: { online, day, week, month },
    signups: Array.from({ length: CHART_DAYS }, (_, i) => {
      const date = new Date(firstDay + i * DAY).toISOString().slice(0, 10);
      return { date, count: byDay.get(date) ?? 0 };
    }),
    sync: {
      connected,
      badKeys,
      failing: failing.map((f) => ({ kind: f.kind, error: f.error!, accounts: f._count })),
    },
    databaseBytes: size[0]!.bytes,
  };
}

export async function listUsers({
  q,
  filter,
  sort,
  page,
}: {
  q: string;
  filter: (typeof FILTERS)[number];
  sort: (typeof SORTS)[number];
  page: number;
}) {
  const filters: Record<typeof filter, Prisma.UserWhereInput> = {
    all: {},
    active: { lastSeenAt: { gt: new Date(Date.now() - 7 * DAY) } },
    unconnected: { gw2Accounts: { none: {} } },
    suspended: { suspendedAt: { not: null } },
    admins: { isAdmin: true },
  };
  const contains = { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" } as const;
  const where: Prisma.UserWhereInput = {
    ...filters[filter],
    ...(q && { OR: [{ email: contains }, { displayName: contains }, { gw2Accounts: { some: { name: contains } } }] }),
  };
  const orderBy = {
    newest: { createdAt: "desc" },
    seen: { lastSeenAt: "desc" },
    name: { displayName: "asc" },
  } as const;
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      include: { gw2Accounts: { select: { name: true }, orderBy: { createdAt: "asc" } } },
      orderBy: [orderBy[sort], { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return {
    total,
    pages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    users: users.map((user) => ({ ...row(user), gw2Accounts: user.gw2Accounts.map((a) => a.name) })),
  };
}

export async function userDetail(id: string, admin: User) {
  const [user, log] = await Promise.all([
    db.user.findUnique({
      where: { id },
      include: {
        gw2Accounts: {
          select: { id: true, name: true, permissions: true, keyInvalid: true, createdAt: true, lastSyncedAt: true },
          orderBy: { createdAt: "asc" },
        },
        passwordResets: { where: { expiresAt: { gt: new Date() } }, select: { expiresAt: true } },
        _count: { select: { sessions: { where: { expiresAt: { gt: new Date() } } } } },
      },
    }),
    recentLog({ targetId: id }),
  ]);
  return (
    user && {
      ...row(user),
      suspendedAt: user.suspendedAt,
      // What the admin who's looking may do, so the pages don't have to know the rules.
      canManage: user.id !== admin.id && !user.isSuperAdmin && (!user.isAdmin || admin.isSuperAdmin),
      canChangeRole: user.id !== admin.id && !user.isSuperAdmin && admin.isSuperAdmin,
      sessions: user._count.sessions,
      resetLinkExpiresAt: user.passwordResets[0]?.expiresAt ?? null,
      gw2Accounts: user.gw2Accounts,
      log,
    }
  );
}

export const recentLog = (where: Prisma.AdminLogWhereInput = {}) =>
  db.adminLog.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
