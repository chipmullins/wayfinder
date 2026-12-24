import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { number, since } from "@shared/format";
import type { AdminUserRow } from "@shared/types";
import { serverNow } from "@/lib/api";
import { Text } from "../Text";
import { Button, Card, Loaded, Muted, Pills, Row, SearchInput, Select, Tag } from "../ui";
import { useAdmin } from "./shared";

type Filter = "all" | "active" | "unconnected" | "suspended" | "admins";
type Sort = "newest" | "seen" | "name";

export function Users() {
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(typed.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [typed]);
  const search = `q=${encodeURIComponent(q)}&filter=${filter}&sort=${sort}&page=${page}`;
  const query = useAdmin<{ total: number; pages: number; users: AdminUserRow[] }>(`/users?${search}`);
  const total = query.data?.total;
  return (
    <Card
      title="Users"
      aside={total !== undefined && <Muted>{`${number(total)} ${total === 1 ? "user" : "users"}`}</Muted>}
    >
      <SearchInput label="Name, email or GW2 account" value={typed} onChangeText={setTyped} />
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
      <Select
        label="Sort by"
        value={sort}
        onChange={(next) => {
          setSort(next);
          setPage(1);
        }}
        options={[
          ["newest", "Newest first"],
          ["seen", "Last seen"],
          ["name", "Name"],
        ]}
      />
      <Loaded query={query}>
        {({ users, pages }) =>
          users.length ? (
            <>
              <View>
                {users.map((user, i) => (
                  <Row
                    key={user.id}
                    last={i === users.length - 1}
                    onPress={() => router.push({ pathname: "/admin/[id]", params: { id: user.id } })}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
                      <Text kind="strong" numberOfLines={1} style={{ flexShrink: 1 }}>
                        {user.displayName}
                      </Text>
                      {user.isAdmin && <Tag>{user.isSuperAdmin ? "Super admin" : "Admin"}</Tag>}
                      {user.suspended && <Tag bad>Suspended</Tag>}
                    </View>
                    <Text kind="small" numberOfLines={1}>
                      {user.email}
                    </Text>
                    <Text kind="small">
                      {user.gw2Accounts.join(", ") || "No GW2 account"}. Seen {since(user.lastSeenAt, serverNow())}
                    </Text>
                  </Row>
                ))}
              </View>
              {pages > 1 && (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Button disabled={page <= 1} onPress={() => setPage(page - 1)}>
                    Previous
                  </Button>
                  <Text>
                    Page {page} of {pages}
                  </Text>
                  <Button disabled={page >= pages} onPress={() => setPage(page + 1)}>
                    Next
                  </Button>
                </View>
              )}
            </>
          ) : (
            <Muted>No users match.</Muted>
          )
        }
      </Loaded>
    </Card>
  );
}
