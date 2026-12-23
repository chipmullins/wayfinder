import { useState } from "react";
import { ItemPanel } from "../components/ItemPanel";
import { TradeRow } from "../components/TradeRow";
import { Card, Coins, Loaded, PageTitle, Pills, Problem } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { number } from "../lib/format";
import type { AccountValue, Suggestion } from "../lib/types";

type Tab = keyof AccountValue["suggestions"];
type Pace = "now" | "listed";
const PAGE = 40;

const ABOUT: Record<Tab, string> = {
  sell: "Items worth more sold than salvaged. One stack of each crafting material is left out, so you still have some to craft with.",
  salvage:
    "Worth is what the materials sell for on average, after fees and the cost of the kit. A single salvage can give more or less.",
  keep: "Bound items, things you can use, and one stack of each crafting material.",
};

export function ValuePage() {
  const query = usePlayerData<AccountValue>("/value");
  const [pace, setPace] = useState<Pace>("now");
  const [tab, setTab] = useState<Tab>("sell");
  const [limit, setLimit] = useState(PAGE);
  const [itemId, setItemId] = useState<number | null>(null);
  return (
    <>
      <PageTitle note="What your coin and everything you could sell adds up to, after fees.">Account value</PageTitle>
      <Loaded query={query}>
        {({ problem, total, parts, suggestions }) => {
          const { count, rows, total: groupTotal } = suggestions[tab];
          return (
            <>
              <Problem>{problem}</Problem>
              <div className="with-panel">
                <div className="stack">
                  <Card>
                    <div className="card-head">
                      <p className="total">
                        <Coins copper={total[pace]} />
                      </p>
                      <Pills
                        label="How you'd sell"
                        value={pace}
                        onChange={setPace}
                        options={[
                          ["now", "Sell right away"],
                          ["listed", "List and wait"],
                        ]}
                      />
                    </div>
                    {parts.length ? (
                      <ul className="worth-parts">
                        {parts.map(({ name, note, worth }) => (
                          <li key={name}>
                            <span>
                              {name}
                              {note && <small>{note}</small>}
                            </span>
                            <b>
                              <Coins copper={worth[pace]} />
                            </b>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="muted">Nothing to add up yet.</p>
                    )}
                    <p className="muted">
                      {pace === "now"
                        ? "Uses the highest buy offers. Selling a lot of one item at once can push the price down."
                        : "Uses the lowest listings, so items may take a while to sell."}{" "}
                      Gear you're wearing isn't counted.
                    </p>
                  </Card>
                  <Card>
                    <div className="card-head">
                      <h2>What to do with your items</h2>
                      <Pills
                        label="Suggestion"
                        value={tab}
                        onChange={(next) => {
                          setTab(next);
                          setLimit(PAGE);
                        }}
                        options={(["sell", "salvage", "keep"] as const).map((key) => [
                          key,
                          `${{ sell: "Sell", salvage: "Salvage", keep: "Keep" }[key]} ${number(suggestions[key].count)}`,
                        ])}
                      />
                    </div>
                    <p className="muted">
                      {ABOUT[tab]}
                      {rows.length > 0 && tab !== "keep" && (
                        <>
                          {" "}
                          All together:{" "}
                          <b>
                            <Coins copper={groupTotal[pace]} />
                          </b>
                        </>
                      )}
                    </p>
                    {rows.length > 0 && (
                      <ul className="trades">
                        {rows.slice(0, limit).map((row) => (
                          <Row
                            key={`${row.item.id}${row.bound}`}
                            row={row}
                            pace={pace}
                            selected={row.item.id === itemId}
                            onSelect={setItemId}
                          />
                        ))}
                      </ul>
                    )}
                    {!rows.length && <p>Nothing here right now.</p>}
                    {rows.length > limit && (
                      <button className="button small" onClick={() => setLimit(limit + PAGE)}>
                        Show more
                      </button>
                    )}
                    {rows.length <= limit && count > rows.length && (
                      <p className="muted">
                        Showing the {number(rows.length)} most valuable of {number(count)}.
                      </p>
                    )}
                  </Card>
                </div>
                <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
              </div>
            </>
          );
        }}
      </Loaded>
    </>
  );
}

const Row = ({
  row,
  pace,
  selected,
  onSelect,
}: {
  row: Suggestion;
  pace: Pace;
  selected: boolean;
  onSelect(id: number): void;
}) => (
  <TradeRow
    item={row.item}
    count={row.count}
    note={row.reason ?? row.places.map(({ place }) => place).join(", ")}
    selected={selected}
    onSelect={onSelect}
  >
    {row.worth[pace] > 0 ? (
      <Coins copper={row.worth[pace]} />
    ) : (
      <span className="muted">{row.worth.listed > 0 ? "No offers" : "No value"}</span>
    )}
  </TradeRow>
);
