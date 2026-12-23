import { useState } from "react";
import { ItemPanel } from "../components/ItemPanel";
import { TradeRow } from "../components/TradeRow";
import { Card, Coins, Loaded, PageTitle, Pills, Problem, Slots } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { date } from "../lib/format";
import type { Order, TradingPost } from "../lib/types";

type Tab = "selling" | "buying" | "history";

export function TradingPostPage() {
  const query = usePlayerData<TradingPost>("/trading-post");
  const [tab, setTab] = useState<Tab>("selling");
  const [itemId, setItemId] = useState<number | null>(null);
  return (
    <>
      <PageTitle>Trading Post</PageTitle>
      <Loaded query={query}>
        {({ problem, synced, delivery, buying, selling, history }) => (
          <>
            <Problem>{problem}</Problem>
            {!synced && !problem && (
              <Card>
                <p className="muted">Your orders haven't been read yet. They'll show up after the next sync.</p>
              </Card>
            )}
            {synced && (
              <div className="with-panel">
                <div className="stack">
                  <Card title="Ready to pick up">
                    {delivery && (delivery.coins > 0 || delivery.items.length > 0) ? (
                      <div className="stack">
                        {delivery.coins > 0 && (
                          <p className="total">
                            <Coins copper={delivery.coins} />
                          </p>
                        )}
                        {delivery.items.length > 0 && (
                          <Slots slots={delivery.items} selected={itemId} onSelect={(item) => setItemId(item.id)} />
                        )}
                      </div>
                    ) : (
                      <p className="muted">Nothing is waiting for you.</p>
                    )}
                  </Card>
                  <Card>
                    <div className="card-head">
                      <Pills
                        label="Orders"
                        value={tab}
                        onChange={setTab}
                        options={[
                          ["selling", `Selling ${selling.orders.length}`],
                          ["buying", `Buying ${buying.orders.length}`],
                          ["history", "Finished"],
                        ]}
                      />
                      {tab !== "history" && (
                        <span>
                          {tab === "selling" ? "Listed for " : "Coin tied up: "}
                          <b>
                            <Coins copper={(tab === "selling" ? selling : buying).total} />
                          </b>
                        </span>
                      )}
                    </div>
                    {tab === "history" ? (
                      history.length ? (
                        <ul className="trades">
                          {history.map((trade) => (
                            <TradeRow
                              key={`${trade.side}${trade.id}`}
                              item={trade.item}
                              count={trade.quantity}
                              selected={trade.item.id === itemId}
                              onSelect={setItemId}
                              note={`${trade.side === "sold" ? "Sold" : "Bought"} ${date(trade.when)}`}
                            >
                              <Coins copper={trade.price * trade.quantity} />
                              {trade.quantity > 1 && (
                                <small>
                                  <Coins copper={trade.price} /> each
                                </small>
                              )}
                            </TradeRow>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted">Nothing bought or sold in the past 90 days.</p>
                      )
                    ) : (
                      <Orders
                        side={tab}
                        orders={(tab === "selling" ? selling : buying).orders}
                        itemId={itemId}
                        onSelect={setItemId}
                      />
                    )}
                  </Card>
                </div>
                <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
              </div>
            )}
          </>
        )}
      </Loaded>
    </>
  );
}

function Orders({
  side,
  orders,
  itemId,
  onSelect,
}: {
  side: "selling" | "buying";
  orders: Order[];
  itemId: number | null;
  onSelect(id: number): void;
}) {
  if (!orders.length)
    return (
      <p className="muted">{side === "selling" ? "You aren't selling anything." : "You don't have any buy orders."}</p>
    );
  return (
    <ul className="trades">
      {orders.map((order) => (
        <TradeRow
          key={order.id}
          item={order.item}
          count={order.quantity}
          selected={order.item.id === itemId}
          onSelect={onSelect}
          note={
            <>
              Since {date(order.created)}. <Standing side={side} order={order} />
            </>
          }
        >
          <Coins copper={order.price * order.quantity} />
          {order.quantity > 1 && (
            <small>
              <Coins copper={order.price} /> each
            </small>
          )}
        </TradeRow>
      ))}
    </ul>
  );
}

function Standing({ side, order: { best, beaten } }: { side: "selling" | "buying"; order: Order }) {
  if (best === null) return null;
  if (!beaten) return <>{side === "selling" ? "You have the lowest price." : "You have the highest offer."}</>;
  return (
    <span className="beaten">
      {side === "selling" ? "Undercut, the lowest is now " : "Outbid, the highest is now "}
      <Coins copper={best} />
    </span>
  );
}
