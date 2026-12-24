import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { View } from "react-native";
import { date } from "@shared/format";
import type { Item, Order, Price, TradingPost } from "@shared/types";
import { AlertSwitch } from "@/components/AlertSwitch";
import { useOpenItem } from "@/components/ItemSheet";
import { Screen } from "@/components/Screen";
import { Text } from "@/components/Text";
import { TradeRow } from "@/components/TradeRow";
import { Button, Card, Coins, Link, Loaded, Muted, Notice, Pills, Problem, SearchInput, Slots } from "@/components/ui";
import { api, usePlayerData } from "@/lib/api";
import { colors } from "@/lib/theme";
import { reloadWatches, saveWatch, useRemoveWatch, useWatches, waitingFor } from "@/lib/watches";

type Tab = "selling" | "buying" | "history";
const PAGE = 40;

export default function Trade() {
  const query = usePlayerData<TradingPost>("/trading-post");
  const open = useOpenItem();
  return (
    <Screen main title="Trading Post">
      <PriceLookup />
      <Loaded query={query}>
        {(data) => {
          const { problem, synced, delivery } = data;
          return (
            <>
              <Problem>{problem}</Problem>
              {!synced && !problem && (
                <Card>
                  <Muted>Your orders haven't been read yet. They'll show up after the next sync.</Muted>
                </Card>
              )}
              {synced && (
                <>
                  <Card title="Ready to pick up">
                    {delivery && (delivery.coins > 0 || delivery.items.length > 0) ? (
                      <>
                        {delivery.coins > 0 && (
                          <Text kind="total">
                            <Coins copper={delivery.coins} />
                          </Text>
                        )}
                        {delivery.items.length > 0 && <Slots slots={delivery.items} onSelect={open} />}
                      </>
                    ) : (
                      <Muted>Nothing is waiting for you.</Muted>
                    )}
                  </Card>
                  <Trades data={data} />
                </>
              )}
            </>
          );
        }}
      </Loaded>
      <WatchList />
    </Screen>
  );
}

function Trades({ data: { selling, buying, history } }: { data: TradingPost }) {
  const [tab, setTab] = useState<Tab>("selling");
  const [limit, setLimit] = useState(PAGE);
  return (
    <Card>
      <Pills
        even
        label="Orders"
        value={tab}
        onChange={(next) => {
          setTab(next);
          setLimit(PAGE);
        }}
        options={[
          ["selling", `Selling ${selling.orders.length}`],
          ["buying", `Buying ${buying.orders.length}`],
          ["history", "Finished"],
        ]}
      />
      <AlertSwitch topic="trades">Alert me when something sells or a buy order fills</AlertSwitch>
      {tab === "history" ? (
        history.length ? (
          <View>
            {history.slice(0, limit).map((trade, i) => (
              <TradeRow
                key={`${trade.side}${trade.id}`}
                item={trade.item}
                count={trade.quantity}
                last={i === Math.min(limit, history.length) - 1}
                note={`${trade.side === "sold" ? "Sold" : "Bought"} ${date(trade.when)}`}
              >
                <Worth price={trade.price} quantity={trade.quantity} />
              </TradeRow>
            ))}
            {history.length > limit && <Button onPress={() => setLimit(limit + PAGE)}>Show more</Button>}
          </View>
        ) : (
          <Muted>Nothing bought or sold in the past 90 days.</Muted>
        )
      ) : (
        <Orders side={tab} {...(tab === "selling" ? selling : buying)} />
      )}
    </Card>
  );
}

const Worth = ({ price, quantity }: { price: number; quantity: number }) => (
  <>
    <Text>
      <Coins copper={price * quantity} />
    </Text>
    {quantity > 1 && (
      <Text kind="small">
        <Coins copper={price} /> each
      </Text>
    )}
  </>
);

function Orders({ side, orders, total }: { side: "selling" | "buying"; orders: Order[]; total: number }) {
  if (!orders.length)
    return <Muted>{side === "selling" ? "You aren't selling anything." : "You don't have any buy orders."}</Muted>;
  return (
    <>
      <Text>
        {side === "selling" ? "Listed for " : "Coin tied up: "}
        <Coins copper={total} />
      </Text>
      <View>
        {orders.map((order, i) => (
          <TradeRow
            key={order.id}
            item={order.item}
            count={order.quantity}
            last={i === orders.length - 1}
            note={
              <>
                Since {date(order.created)}. {standing(side, order)}
              </>
            }
          >
            <Worth price={order.price} quantity={order.quantity} />
          </TradeRow>
        ))}
      </View>
    </>
  );
}

function standing(side: "selling" | "buying", { best, beaten }: Order): ReactNode {
  if (best === null) return null;
  if (!beaten) return side === "selling" ? "You have the lowest price." : "You have the highest offer.";
  return (
    <Text kind="small" color={colors.bad}>
      {side === "selling" ? "Undercut, the lowest is now " : "Outbid, the highest is now "}
      <Coins copper={best} />
    </Text>
  );
}

function PriceLookup() {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  // Waits for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 300);
    return () => clearTimeout(timer);
  }, [text]);
  const results = useQuery({
    queryKey: ["tradeable", search],
    queryFn: () =>
      api<{ items: (Item & { price: Price | null })[] }>(`/trading-post/items?q=${encodeURIComponent(search)}`),
    enabled: search.length >= 2,
    placeholderData: keepPreviousData,
  });
  return (
    <Card>
      <SearchInput label="Look up a price" value={text} onChangeText={setText} />
      {search.length < 2 ? (
        <Muted>Search everything on the Trading Post, not only what you own.</Muted>
      ) : (
        <Loaded query={results}>
          {({ items }) =>
            items.length ? (
              <View>
                {items.map((item, i) => (
                  <TradeRow
                    key={item.id}
                    item={item}
                    last={i === items.length - 1}
                    note={`${item.type}${item.level ? `, level ${item.level}` : ""}`}
                  >
                    <Text>{item.price?.sell ? <Coins copper={item.price.sell} /> : "None listed"}</Text>
                    {!!item.price?.buy && (
                      <Text kind="small">
                        Offer <Coins copper={item.price.buy} />
                      </Text>
                    )}
                  </TradeRow>
                ))}
              </View>
            ) : (
              <Muted>Nothing on the Trading Post by that name.</Muted>
            )
          }
        </Loaded>
      )}
    </Card>
  );
}

function WatchList() {
  const query = useWatches();
  const remove = useRemoveWatch();
  const again = useMutation({ mutationFn: saveWatch, onSuccess: reloadWatches });
  return (
    <Card title="Prices you're watching">
      <AlertSwitch topic="prices">Alert me when a price is reached</AlertSwitch>
      {again.isError && <Notice tone="error">{again.error.message}</Notice>}
      <Loaded query={query}>
        {(watches) =>
          watches.length ? (
            <View>
              {watches.map(({ id, item, side, price, current, reachedAt }, i) => (
                <TradeRow
                  key={id}
                  item={item}
                  last={i === watches.length - 1}
                  note={
                    <>
                      {waitingFor(side)}
                      <Coins copper={price} />
                      {reachedAt && (
                        <Text kind="small" color={colors.green}>
                          . Reached {date(reachedAt)}
                        </Text>
                      )}
                    </>
                  }
                  below={
                    <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 20, minHeight: 26 }}>
                      {reachedAt && (
                        <Link
                          disabled={again.isPending}
                          onPress={() => again.mutate({ itemId: item.id, side, price })}
                          label={`Watch ${item.name} again`}
                        >
                          Watch again
                        </Link>
                      )}
                      <Link
                        disabled={remove.isPending}
                        onPress={() => remove.mutate(id)}
                        label={`Stop watching ${item.name}`}
                      >
                        Remove
                      </Link>
                    </View>
                  }
                >
                  {current === null ? (
                    <Text kind="small">None now</Text>
                  ) : (
                    <>
                      <Text kind="small">Now</Text>
                      <Text>
                        <Coins copper={current} />
                      </Text>
                    </>
                  )}
                </TradeRow>
              ))}
            </View>
          ) : (
            <Muted>Look up an item, then choose "Watch the price".</Muted>
          )
        }
      </Loaded>
    </Card>
  );
}
