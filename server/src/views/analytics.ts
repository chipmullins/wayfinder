import { events } from "../events/schedule.js";
import { Prisma } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";
import { APP_PAGES, PAGES } from "../usage/pages.js";

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const COHORTS = 8;
// Open pages report once a minute.
const LIVE = 2 * 60_000;

export const RANGES = [7, 30, 90, 365] as const;
export const PLATFORMS = ["all", "web", "app"] as const;
type Platform = (typeof PLATFORMS)[number];

const { sql } = Prisma;
const onPlatform = (platform: Platform) =>
  platform === "all" ? Prisma.empty : platform === "web" ? sql`AND "platform" = 'web'` : sql`AND "platform" <> 'web'`;

export async function analytics(days: number, platform: Platform, tz: string, now = Date.now()) {
  // Days start at midnight where the admin is. The database stores UTC.
  const [bounds] = await db.$queryRaw<{ today: string; start: Date }[]>(sql`
    WITH "local" AS (SELECT date_trunc('day', ${new Date(now)}::timestamptz AT TIME ZONE ${tz}) AS "today")
    SELECT to_char("today", 'YYYY-MM-DD') AS "today",
      ("today" - make_interval(days => ${days - 1}::int)) AT TIME ZONE ${tz} AS "start" FROM "local"`);
  const { today, start } = bounds!;
  const until = new Date(now + 1);
  const filter = onPlatform(platform);
  const during = (from: Date, to: Date) => sql`"at" >= ${from} AND "at" < ${to} ${filter}`;
  const range = during(start, until);
  // The same stretch of time just before, so half a day today isn't compared with a full one.
  const before = during(new Date(start.getTime() - days * DAY), new Date(now - days * DAY));
  const local = sql`("at" AT TIME ZONE 'UTC' AT TIME ZONE ${tz})`;

  const countVisits = (column: Prisma.Sql, extra = Prisma.empty) =>
    db.$queryRaw<{ name: string; visits: number }[]>(sql`
      SELECT ${column} AS "name", count(DISTINCT "visitId")::int AS "visits" FROM "PageView"
      WHERE ${range} AND ${column} IS NOT NULL ${extra} GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 12`);

  const [
    totals,
    previous,
    daily,
    pages,
    pagesBefore,
    ends,
    hours,
    platforms,
    devices,
    browsers,
    versions,
    referrers,
    people,
    live,
    firstView,
  ] = await Promise.all([
    totalsFor(range),
    totalsFor(before),
    db.$queryRaw<{ day: string; views: number; players: number; visits: number }[]>(sql`
        SELECT to_char(${local}, 'YYYY-MM-DD') AS "day", count(*)::int AS "views",
          count(DISTINCT "userId")::int AS "players", count(DISTINCT "visitId")::int AS "visits"
        FROM "PageView" WHERE ${range} GROUP BY 1`),
    db.$queryRaw<{ page: string; views: number; players: number; visits: number; seconds: number }[]>(sql`
        SELECT "page", count(*)::int AS "views", count(DISTINCT "userId")::int AS "players",
          count(DISTINCT "visitId")::int AS "visits",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY "seconds")::float8 AS "seconds"
        FROM "PageView" WHERE ${range} GROUP BY 1`),
    db.$queryRaw<{ page: string; views: number }[]>(sql`
        SELECT "page", count(*)::int AS "views" FROM "PageView" WHERE ${before} GROUP BY 1`),
    db.$queryRaw<{ page: string; starts: number; ends: number }[]>(sql`
        WITH "ordered" AS (
          SELECT "page", row_number() OVER (PARTITION BY "visitId" ORDER BY "at", "id") AS "first",
            row_number() OVER (PARTITION BY "visitId" ORDER BY "at" DESC, "id" DESC) AS "last"
          FROM "PageView" WHERE ${range})
        SELECT "page", count(*) FILTER (WHERE "first" = 1)::int AS "starts", count(*) FILTER (WHERE "last" = 1)::int AS "ends"
        FROM "ordered" GROUP BY 1`),
    db.$queryRaw<{ weekday: number; hour: number; views: number }[]>(sql`
        SELECT extract(isodow FROM ${local})::int AS "weekday", extract(hour FROM ${local})::int AS "hour", count(*)::int AS "views"
        FROM "PageView" WHERE ${range} GROUP BY 1, 2`),
    countVisits(sql`"platform"`),
    countVisits(sql`"device"`, sql`AND "platform" = 'web'`),
    countVisits(sql`"browser"`),
    countVisits(sql`"platform" || ' ' || "version"`),
    countVisits(sql`"referrer"`),
    db.$queryRaw<
      { id: string; displayName: string; views: number; visits: number; seconds: number; favorite: string }[]
    >(sql`
        SELECT "u"."id", "u"."displayName", count(*)::int AS "views", count(DISTINCT "visitId")::int AS "visits",
          sum("seconds")::int AS "seconds", mode() WITHIN GROUP (ORDER BY "page") AS "favorite"
        FROM "PageView" JOIN "User" "u" ON "u"."id" = "userId" WHERE ${range}
        GROUP BY "u"."id" ORDER BY "visits" DESC, "views" DESC LIMIT 10`),
    db.$queryRaw<{ page: string; people: number }[]>(sql`
        SELECT "page", count(*)::int AS "people" FROM (
          SELECT DISTINCT ON ("visitId") "page" FROM "PageView" WHERE "lastAt" > ${new Date(now - LIVE)} ${filter}
          ORDER BY "visitId", "lastAt" DESC) AS "now" GROUP BY 1 ORDER BY 2 DESC, 1`),
    db.pageView.aggregate({ _min: { at: true } }),
  ]);

  const byDay = new Map(daily.map((row) => [row.day, row]));
  const byPage = new Map(pages.map((row) => [row.page, row]));
  const viewsBefore = new Map(pagesBefore.map((row) => [row.page, row.views]));
  const endsOf = new Map(ends.map((row) => [row.page, row]));
  // Only the app has these pages, so don't list them as unused on the website.
  const known = PAGES.filter((page) => platform !== "web" || !APP_PAGES.includes(page));
  return {
    since: firstView._min.at,
    totals,
    previous: firstView._min.at && firstView._min.at < start ? previous : null,
    daily: Array.from({ length: days }, (_, i) => {
      const day = new Date(Date.parse(today) - (days - 1 - i) * DAY).toISOString().slice(0, 10);
      return byDay.get(day) ?? { day, views: 0, players: 0, visits: 0 };
    }),
    // Pages nobody opened are listed too, since that's worth knowing.
    pages: [...new Set<string>([...known, ...byPage.keys()])]
      .map((page) => ({
        page,
        views: byPage.get(page)?.views ?? 0,
        players: byPage.get(page)?.players ?? 0,
        visits: byPage.get(page)?.visits ?? 0,
        seconds: byPage.get(page)?.seconds ?? 0,
        starts: endsOf.get(page)?.starts ?? 0,
        ends: endsOf.get(page)?.ends ?? 0,
        viewsBefore: viewsBefore.get(page) ?? 0,
      }))
      .sort((a, b) => b.views - a.views || a.page.localeCompare(b.page)),
    hours,
    sources: { platforms, devices, browsers, versions, referrers },
    people,
    live,
  };
}

async function totalsFor(range: Prisma.Sql) {
  const [row] = await db.$queryRaw<
    { views: number; visits: number; players: number; guestVisits: number; visitSeconds: number }[]
  >(sql`
    WITH "visits" AS (
      SELECT "visitId", count(*) AS "views", sum("seconds") AS "seconds", count("userId") = 0 AS "guest"
      FROM "PageView" WHERE ${range} GROUP BY 1)
    SELECT coalesce(sum("views"), 0)::int AS "views", count(*)::int AS "visits",
      (SELECT count(DISTINCT "userId")::int FROM "PageView" WHERE ${range}) AS "players",
      count(*) FILTER (WHERE "guest")::int AS "guestVisits",
      coalesce(percentile_cont(0.5) WITHIN GROUP (ORDER BY "seconds"), 0)::float8 AS "visitSeconds"
    FROM "visits"`);
  return row!;
}

/** What players do with the site overall. It comes from their saved choices, so it covers all of its history. */
export async function engagement(now = Date.now()) {
  const thisWeek = mondayOf(now);
  const firstWeek = thisWeek - (COHORTS - 1) * WEEK;
  const [[funnel], [features], joined, returned, firstView, stars, goals, watches] = await Promise.all([
    db.$queryRaw<{ signedUp: number; connected: number; cameBack: number; activeNow: number }[]>(sql`
      WITH "people" AS (
        SELECT EXISTS (SELECT 1 FROM "Gw2Account" WHERE "userId" = "u"."id") AS "connected",
          "lastSeenAt" >= "createdAt" + interval '1 day' AS "back", "lastSeenAt" > ${new Date(now - WEEK)} AS "active"
        FROM "User" "u")
      SELECT count(*)::int AS "signedUp", count(*) FILTER (WHERE "connected")::int AS "connected",
        count(*) FILTER (WHERE "connected" AND "back")::int AS "cameBack",
        count(*) FILTER (WHERE "connected" AND "back" AND "active")::int AS "activeNow" FROM "people"`),
    db.$queryRaw<Record<"stars" | "achievements" | "goals" | "watches" | "alerts" | "accounts", number>[]>(sql`
      SELECT (SELECT count(DISTINCT "userId")::int FROM "TrackedEvent") AS "stars",
        (SELECT count(DISTINCT "userId")::int FROM "TrackedAchievement") AS "achievements",
        (SELECT count(DISTINCT "a"."userId")::int FROM "Goal" JOIN "Gw2Account" "a" ON "a"."id" = "gw2AccountId") AS "goals",
        (SELECT count(DISTINCT "userId")::int FROM "PriceWatch") AS "watches",
        (SELECT count(DISTINCT "s"."userId")::int FROM "PushDevice" JOIN "Session" "s" ON "s"."id" = "sessionId") AS "alerts",
        (SELECT count(*)::int FROM (SELECT 1 FROM "Gw2Account" GROUP BY "userId" HAVING count(*) > 1) AS "x") AS "accounts"`),
    db.$queryRaw<{ week: Date; count: number }[]>(sql`
      SELECT date_trunc('week', "createdAt") AS "week", count(*)::int AS "count" FROM "User"
      WHERE "createdAt" >= ${new Date(firstWeek)} GROUP BY 1`),
    db.$queryRaw<{ joined: Date; week: Date; count: number }[]>(sql`
      SELECT date_trunc('week', "u"."createdAt") AS "joined", date_trunc('week', "at") AS "week", count(DISTINCT "u"."id")::int AS "count"
      FROM "PageView" JOIN "User" "u" ON "u"."id" = "userId" WHERE "u"."createdAt" >= ${new Date(firstWeek)} GROUP BY 1, 2`),
    db.pageView.aggregate({ _min: { at: true } }),
    db.trackedEvent.groupBy({
      by: ["eventId"],
      _count: true,
      orderBy: [{ _count: { eventId: "desc" } }, { eventId: "asc" }],
      take: 8,
    }),
    db.goal.groupBy({
      by: ["itemId"],
      _count: true,
      orderBy: [{ _count: { itemId: "desc" } }, { itemId: "asc" }],
      take: 8,
    }),
    db.priceWatch.groupBy({
      by: ["itemId"],
      _count: true,
      orderBy: [{ _count: { itemId: "desc" } }, { itemId: "asc" }],
      take: 8,
    }),
  ]);
  const itemIds = [...new Set([...goals, ...watches].map((row) => String(row.itemId)))];
  const items = await db.gameData.findMany({ where: { kind: "items", id: { in: itemIds } } });
  const itemNames = new Map(items.map((item) => [item.id, (item.data as { name?: string } | null)?.name]));
  const itemName = (id: number) => itemNames.get(String(id)) ?? `Item ${id}`;
  const eventNames = new Map(events.map((event) => [event.id, event.name]));

  const joinedIn = new Map(joined.map((row) => [row.week.getTime(), row.count]));
  const active = new Map(returned.map((row) => [`${row.joined.getTime()} ${row.week.getTime()}`, row.count]));
  // Page views weren't counted before this, so earlier weeks are unknown rather than empty.
  const recording = firstView._min.at ? mondayOf(firstView._min.at.getTime()) : Infinity;
  return {
    funnel: funnel!,
    features: features!,
    retention: Array.from({ length: COHORTS }, (_, i) => firstWeek + i * WEEK).map((week) => ({
      week: new Date(week).toISOString().slice(0, 10),
      joined: joinedIn.get(week) ?? 0,
      active: Array.from({ length: (thisWeek - week) / WEEK + 1 }, (_, i) => {
        const then = week + i * WEEK;
        return then < recording ? null : (active.get(`${week} ${then}`) ?? 0);
      }),
    })),
    popular: {
      events: stars.map((row) => ({ name: eventNames.get(row.eventId) ?? row.eventId, players: row._count })),
      goals: goals.map((row) => ({ name: itemName(row.itemId), players: row._count })),
      watches: watches.map((row) => ({ name: itemName(row.itemId), players: row._count })),
    },
  };
}

function mondayOf(time: number): number {
  const day = Math.floor(time / DAY) * DAY;
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
}
