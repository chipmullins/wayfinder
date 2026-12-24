import { View } from "react-native";
import { number } from "@shared/format";
import type { AdminLogEntry, AdminStats } from "@shared/types";
import { colors } from "@/lib/theme";
import { Text } from "../Text";
import { Card, Facts, Loaded, Muted, Row, Stats } from "../ui";
import { AdminLog, useAdmin } from "./shared";

export function Overview() {
  const query = useAdmin<AdminStats>("/stats", 60_000);
  return (
    <Loaded query={query}>
      {({ users, active, signups, sync, databaseBytes }) => (
        <>
          <Card>
            <Stats
              stats={[
                ["Accounts", number(users.total)],
                ["New this week", number(users.newWeek)],
                ["Online now", number(active.online)],
                ["Last 24 hours", number(active.day)],
                ["7 days", number(active.week)],
                ["30 days", number(active.month)],
              ]}
            />
          </Card>
          <Card
            title="Sign-ups in 30 days"
            aside={<Text kind="strong">{number(signups.reduce((sum, s) => sum + s.count, 0))}</Text>}
          >
            <Signups signups={signups} />
          </Card>
          <Card title="Syncing">
            <Facts
              facts={[
                ["GW2 accounts", number(sync.connected)],
                ["Users with one", `${number(users.withAccount)} of ${number(users.total)}`],
                ["Rejected keys", number(sync.badKeys)],
                ["Suspended users", number(users.suspended)],
                ["Database size", `${number(Math.round(databaseBytes / 1_048_576))} MB`],
              ]}
            />
            {sync.failing.length ? (
              <View>
                {sync.failing.map(({ kind, error, accounts }, i) => (
                  <Row
                    key={kind + error}
                    last={i === sync.failing.length - 1}
                    right={<Text kind="strong">{number(accounts)}</Text>}
                  >
                    <Text kind="strong">{kind}</Text>
                    <Text kind="small">GW2 API said: {error}</Text>
                  </Row>
                ))}
              </View>
            ) : (
              <Muted>No sync problems right now.</Muted>
            )}
          </Card>
        </>
      )}
    </Loaded>
  );
}

// Days are counted in UTC, so format them that way too.
const day = (date: string) =>
  new Date(date).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC" });

function Signups({ signups }: { signups: AdminStats["signups"] }) {
  const most = Math.max(1, ...signups.map((s) => s.count));
  const total = signups.reduce((sum, s) => sum + s.count, 0);
  return (
    <View
      accessible
      accessibilityLabel={`${number(total)} sign-ups in the last ${signups.length} days, at most ${number(most)} in a day`}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3, height: 90 }}>
        {signups.map(({ date, count }) => (
          <View
            key={date}
            style={{
              flex: 1,
              height: count ? `${(count / most) * 100}%` : 2,
              borderTopLeftRadius: 3,
              borderTopRightRadius: 3,
              backgroundColor: count ? colors.stroke : colors.line,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 5 }}>
        <Text kind="small">{day(signups[0]!.date)}</Text>
        <Text kind="small">Busiest day: {number(Math.max(...signups.map((s) => s.count)))}</Text>
        <Text kind="small">Today</Text>
      </View>
    </View>
  );
}

export function Activity() {
  const query = useAdmin<{ log: AdminLogEntry[] }>("/log");
  return (
    <Card title="Admin activity">
      <Loaded query={query}>{({ log }) => <AdminLog entries={log} />}</Loaded>
    </Card>
  );
}
