import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { View } from "react-native";
import { dateTime, number, percent } from "@shared/format";
import type { AdminLogEntry } from "@shared/types";
import { api, queryClient } from "@/lib/api";
import { colors } from "@/lib/theme";
import { Bold, Text } from "../Text";
import { Muted } from "../ui";

/** Admin numbers change all the time, so they're always loaded again. */
export const useAdmin = <T,>(path: string, every?: number) =>
  useQuery({
    queryKey: ["admin", path],
    queryFn: () => api<T>(`/admin${path}`),
    staleTime: 0,
    refetchInterval: every,
    placeholderData: (previous, query) =>
      String(query?.queryKey[1]).split("?")[0] === path.split("?")[0] ? previous : undefined,
  });
export const reloadAdmin = () => queryClient.invalidateQueries({ queryKey: ["admin"] });

const ACTIONS: Record<string, [string, string]> = {
  "reset-link": ["made a password reset link for", ""],
  "sign-out": ["signed", "out everywhere"],
  suspend: ["suspended", ""],
  unsuspend: ["lifted the suspension on", ""],
  "make-admin": ["made", "an admin"],
  "remove-admin": ["removed the admin role from", ""],
  delete: ["deleted", ""],
  announce: ["posted", ""],
  "end-announcement": ["ended", ""],
};
const NOT_USERS = ["announce", "end-announcement"];

export function AdminLog({ entries }: { entries: AdminLogEntry[] }) {
  if (!entries.length) return <Muted>Nothing yet.</Muted>;
  const deleted = new Set(entries.filter((e) => e.action === "delete").map((e) => e.targetId));
  return (
    <View>
      {entries.map((entry, i) => {
        const [before, after] = ACTIONS[entry.action] ?? [entry.action, ""];
        const gone = NOT_USERS.includes(entry.action) || deleted.has(entry.targetId);
        const open = () => router.push({ pathname: "/admin/[id]", params: { id: entry.targetId } });
        return (
          <View
            key={entry.id}
            style={[
              { paddingVertical: 9 },
              i < entries.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line },
            ]}
          >
            <Text>
              {entry.adminName} {before}{" "}
              <Bold color={gone ? undefined : colors.gold} onPress={gone ? undefined : open}>
                {entry.targetName}
              </Bold>
              {after && ` ${after}`}
            </Text>
            <Text kind="small">{dateTime(entry.createdAt)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function Ranking({ rows, of }: { rows: [name: string, count: number][]; of?: number }) {
  if (!rows.length) return <Muted>Nothing in this time.</Muted>;
  const total = of ?? rows.reduce((sum, [, count]) => sum + count, 0);
  return rows.map(([name, count]) => (
    <View key={name} style={{ gap: 3 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
        <Text style={{ flex: 1 }}>{name}</Text>
        <Text>
          <Bold>{number(count)}</Bold> <Text kind="small">{percent(count, total)}%</Text>
        </Text>
      </View>
      <Share part={count / Math.max(1, total)} />
    </View>
  ));
}

export const Share = ({ part }: { part: number }) => (
  <View style={{ height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: colors.line }}>
    <View
      style={{ width: `${Math.min(100, part * 100)}%`, height: "100%", borderRadius: 4, backgroundColor: "#a87516" }}
    />
  </View>
);
