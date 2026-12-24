import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { clock, number, roughly } from "@shared/format";
import type { ItemChange, PlaySession } from "@shared/types";
import { serverNow, usePlayerData } from "@/lib/api";
import { colors } from "@/lib/theme";
import { useOpenItem } from "./ItemSheet";
import { Bold, Text } from "./Text";
import { Coins, Icon, ItemIcon, Link, Loaded, Row, Stats } from "./ui";

const FEW = 18;

const Signed = ({ value, children }: { value: number; children: ReactNode }) => (
  <Bold color={value > 0 ? colors.green : undefined}>
    {value > 0 ? "+" : value < 0 ? "−" : ""}
    {children}
  </Bold>
);
/** Both go inside a Text. */
export const Change = ({ value }: { value: number }) => <Signed value={value}>{number(Math.abs(value))}</Signed>;
export const CoinChange = ({ value }: { value: number }) => (
  <Signed value={value}>
    <Coins copper={Math.abs(value)} />
  </Signed>
);

const shortDay = (time: number) =>
  new Date(time).toDateString() === new Date(serverNow()).toDateString()
    ? "Today"
    : new Date(time).toLocaleDateString([], { month: "short", day: "numeric" });

/** When it was played. A sync only sees totals, so sometimes all we can give is the window it happened in. */
export function sessionTime({ startedAt, endedAt, exact }: PlaySession): string {
  const [start, end] = [Date.parse(startedAt), Date.parse(endedAt)];
  const sameDay = new Date(start).toDateString() === new Date(end).toDateString();
  const from = `${shortDay(start)}, ${clock(start)}`;
  const to = sameDay ? clock(end) : `${shortDay(end)}, ${clock(end)}`;
  return exact ? `${from} to ${to}` : `Some time between ${from} and ${to}`;
}

export const SessionSummary = ({ session }: { session: PlaySession }) => (
  <Stats
    stats={[
      ["Played", roughly(session.playedSeconds * 1000)],
      ["Gold", <CoinChange key="gold" value={session.coins} />],
      session.points !== 0 && ["Achievements", <Change key="points" value={session.points} />],
      session.masteryPoints !== 0 && ["Mastery points", <Change key="mastery" value={session.masteryPoints} />],
    ]}
  />
);

function Items({ title, items }: { title: string; items: ItemChange[] }) {
  const [all, setAll] = useState(false);
  const open = useOpenItem();
  if (!items.length) return null;
  const shown = all ? items : items.slice(0, FEW);
  return (
    <View style={{ gap: 4 }}>
      <Text kind="strong" accessibilityRole="header">
        {title}
      </Text>
      <View>
        {shown.map((item, i) => (
          <Row
            key={item.id}
            last={i === shown.length - 1}
            left={<ItemIcon item={item} size={30} />}
            onPress={() => open(item)}
            right={
              <Text>
                <Change value={item.change} />
              </Text>
            }
          >
            {item.name}
          </Row>
        ))}
      </View>
      {items.length > FEW && (
        <Link onPress={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</Link>
      )}
    </View>
  );
}

/** Everything that changed while playing. */
export function SessionDetails({ session }: { session: PlaySession }) {
  const query = usePlayerData<{ items: ItemChange[] }>(`/sessions/${session.id}`);
  return (
    <>
      <SessionSummary session={session} />
      {session.currencies.length > 0 && (
        <View>
          {session.currencies.map((c, i) => (
            <Row
              key={c.id}
              last={i === session.currencies.length - 1}
              left={<Icon src={c.icon} name={c.name} size={26} />}
              right={
                <Text>
                  <Change value={c.change} />
                </Text>
              }
            >
              {c.name}
            </Row>
          ))}
        </View>
      )}
      <Loaded query={query}>
        {({ items }) => (
          <>
            <Items title="Items gained" items={items.filter((item) => item.change > 0)} />
            <Items title="Used, sold or salvaged" items={items.filter((item) => item.change < 0)} />
          </>
        )}
      </Loaded>
    </>
  );
}

export function EarlierSession({ session, last }: { session: PlaySession; last: boolean }) {
  const [open, setOpen] = useState(false);
  const { itemsGained } = session;
  return (
    <View style={!last && { borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, minHeight: 54 }}
      >
        <View style={{ flex: 1 }}>
          <Text kind="strong">{sessionTime(session)}</Text>
          <Text kind="small">
            {roughly(session.playedSeconds * 1000)} played
            {itemsGained > 0 && `, ${number(itemsGained)} different ${itemsGained === 1 ? "item" : "items"} gained`}
          </Text>
        </View>
        <Text>
          <CoinChange value={session.coins} />
        </Text>
      </Pressable>
      {open && (
        <View style={{ gap: 10, paddingBottom: 12 }}>
          <SessionDetails session={session} />
        </View>
      )}
    </View>
  );
}
