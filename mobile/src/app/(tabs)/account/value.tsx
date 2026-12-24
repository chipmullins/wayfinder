import { useState } from "react";
import { View } from "react-native";
import { number } from "@shared/format";
import type { AccountValue } from "@shared/types";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { TradeRow } from "@/components/TradeRow";
import { Button, Card, Coins, Loaded, Muted, Pills, Problem, Row } from "@/components/ui";
import { usePlayerData } from "@/lib/api";

type Tab = keyof AccountValue["suggestions"];
type Pace = "now" | "listed";
const PAGE = 40;

const NAMES: Record<Tab, string> = { sell: "Sell", salvage: "Salvage", keep: "Keep" };
const ABOUT: Record<Tab, string> = {
  sell: "Items worth more sold than salvaged. One stack of each crafting material is left out, so you still have some to craft with.",
  salvage:
    "Worth is what the materials sell for on average, after fees and the cost of the kit. A single salvage can give more or less.",
  keep: "Bound items, things you can use, and one stack of each crafting material.",
};

export default function Value() {
  const query = usePlayerData<AccountValue>("/value");
  const [pace, setPace] = useState<Pace>("now");
  return (
    <Screen title="Account value" note="After Trading Post fees">
      <Loaded query={query}>
        {({ problem, total, parts, suggestions }) => (
          <>
            <Problem>{problem}</Problem>
            <Card>
              <Pills
                even
                label="How you'd sell"
                value={pace}
                onChange={setPace}
                options={[
                  ["now", "Sell right away"],
                  ["listed", "List and wait"],
                ]}
              />
              <Text kind="total">
                <Coins copper={total[pace]} />
              </Text>
              {parts.length ? (
                <View>
                  {parts.map(({ name, note, worth }, i) => (
                    <Row
                      key={name}
                      last={i === parts.length - 1}
                      right={
                        <Text>
                          <Coins copper={worth[pace]} />
                        </Text>
                      }
                    >
                      <Text>{name}</Text>
                      {note && <Text kind="small">{note}</Text>}
                    </Row>
                  ))}
                </View>
              ) : (
                <Muted>Nothing to add up yet.</Muted>
              )}
              <Muted>
                {pace === "now"
                  ? "Uses the highest buy offers. Selling a lot of one item at once can push the price down."
                  : "Uses the lowest listings, so items may take a while to sell."}{" "}
                Gear you're wearing isn't counted.
              </Muted>
            </Card>
            <Suggestions suggestions={suggestions} pace={pace} />
          </>
        )}
      </Loaded>
    </Screen>
  );
}

function Suggestions({ suggestions, pace }: { suggestions: AccountValue["suggestions"]; pace: Pace }) {
  const [tab, setTab] = useState<Tab>("sell");
  const [limit, setLimit] = useState(PAGE);
  const { count, rows, total } = suggestions[tab];
  const shown = rows.slice(0, limit);
  return (
    <Card title="What to do with your items">
      <Pills
        even
        label="Suggestion"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setLimit(PAGE);
        }}
        options={(["sell", "salvage", "keep"] as const).map((key) => [
          key,
          `${NAMES[key]} ${number(suggestions[key].count)}`,
        ])}
      />
      <Muted>{ABOUT[tab]}</Muted>
      {rows.length > 0 && tab !== "keep" && (
        <Text>
          All together: <Coins copper={total[pace]} />
        </Text>
      )}
      {shown.length ? (
        <View>
          {shown.map((row, i) => (
            <TradeRow
              key={`${row.item.id}${row.bound}`}
              item={row.item}
              count={row.count}
              last={i === shown.length - 1}
              note={row.reason ?? row.places.map(({ place }) => place).join(", ")}
            >
              {row.worth[pace] > 0 ? (
                <Text>
                  <Coins copper={row.worth[pace]} />
                </Text>
              ) : (
                <Text kind="small">{row.worth.listed > 0 ? "No offers" : "No value"}</Text>
              )}
            </TradeRow>
          ))}
        </View>
      ) : (
        <Muted>Nothing here right now.</Muted>
      )}
      {rows.length > limit && <Button onPress={() => setLimit(limit + PAGE)}>Show more</Button>}
      {rows.length <= limit && count > rows.length && (
        <Muted>
          Showing the {number(rows.length)} most valuable of {number(count)}.
        </Muted>
      )}
    </Card>
  );
}
