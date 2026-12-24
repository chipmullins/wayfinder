import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, queryClient } from "../lib/api";
import { date } from "../lib/format";
import type { Price, PriceWatch } from "../lib/types";
import { AlertToggle, readTopics, setTopic } from "./alerts";
import { TradeRow } from "./TradeRow";
import { Card, Coins, Loaded, Notice, Pills } from "./ui";

type Side = PriceWatch["side"];
const WATCHES = ["watches"];

const useWatches = () =>
  useQuery({
    queryKey: WATCHES,
    queryFn: () => api<{ watches: PriceWatch[] }>("/trading-post/watches").then((r) => r.watches),
    refetchInterval: 5 * 60_000,
  });

const reload = () => queryClient.invalidateQueries({ queryKey: WATCHES });
const saveWatch = (watch: { itemId: number; side: Side; price: number }) => api("/trading-post/watches", "PUT", watch);

const useRemove = () =>
  useMutation({ mutationFn: (id: string) => api(`/trading-post/watches/${id}`, "DELETE"), onSuccess: reload });

const waitingFor = (side: Side) => (side === "buy" ? "Until it's listed for " : "Until someone offers ");

/** Shows what's being watched for one item, with a form to add a price. */
export function PriceWatches({ itemId, price }: { itemId: number; price: Price }) {
  const mine = useWatches().data?.filter((watch) => watch.item.id === itemId) ?? [];
  const [side, setSide] = useState<Side>("buy");
  const [open, setOpen] = useState(false);
  const remove = useRemove();
  const save = useMutation({
    mutationFn: saveWatch,
    onSuccess: async () => {
      setOpen(false);
      await reload();
      if (!readTopics().includes("prices")) await setTopic("prices", true);
    },
  });
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const part = (name: string) => Number(form.get(name)) || 0;
    save.mutate({ itemId, side, price: part("gold") * 10_000 + part("silver") * 100 + part("copper") });
  };
  const start = (side === "buy" ? price.sell : price.buy) ?? 0;
  const parts = { gold: Math.floor(start / 10_000), silver: Math.floor(start / 100) % 100, copper: start % 100 };
  return (
    <div className="watch">
      {mine.map((watch) => (
        <p key={watch.id}>
          <span>
            {watch.reachedAt ? "Reached: " : "Watching "}
            {!watch.reachedAt && waitingFor(watch.side).toLowerCase()}
            <Coins copper={watch.price} />
          </span>
          <button className="link" onClick={() => remove.mutate(watch.id)} disabled={remove.isPending}>
            Remove
          </button>
        </p>
      ))}
      {!open ? (
        <button className="button small" onClick={() => setOpen(true)}>
          Watch the price
        </button>
      ) : (
        <form onSubmit={onSubmit}>
          <strong>Tell me when</strong>
          <Pills
            label="Tell me when"
            value={side}
            onChange={setSide}
            options={[
              ["buy", "I can buy it for"],
              ["sell", "I can sell it for"],
            ]}
          />
          <div className="coin-input" key={side}>
            {(["gold", "silver", "copper"] as const).map((metal) => (
              <label key={metal} className={metal}>
                <input
                  name={metal}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={metal === "gold" ? 200_000 : 99}
                  defaultValue={parts[metal]}
                  aria-label={metal}
                />
                <abbr title={metal}>{metal.charAt(0)}</abbr>
              </label>
            ))}
          </div>
          <small>
            {side === "buy"
              ? "For when the lowest listing drops this far."
              : "For when the highest offer gets this high."}
          </small>
          {save.isError && <Notice tone="error">{save.error.message}</Notice>}
          <div className="watch-buttons">
            <button className="button primary small" disabled={save.isPending}>
              Watch
            </button>
            <button type="button" className="link" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function WatchList({ selected, onSelect }: { selected: number | null; onSelect(id: number): void }) {
  const query = useWatches();
  const remove = useRemove();
  const again = useMutation({ mutationFn: saveWatch, onSuccess: reload });
  return (
    <Card title="Prices you're watching">
      <AlertToggle topic="prices">Alert me when a price is reached</AlertToggle>
      {again.isError && <Notice tone="error">{again.error.message}</Notice>}
      <Loaded query={query}>
        {(watches) =>
          watches.length ? (
            <ul className="trades">
              {watches.map(({ id, item, side, price, current, reachedAt }) => (
                <TradeRow
                  key={id}
                  item={item}
                  count={1}
                  selected={item.id === selected}
                  onSelect={onSelect}
                  note={
                    <>
                      {waitingFor(side)}
                      <Coins copper={price} />
                      {reachedAt && <span className="reached">. Reached {date(reachedAt)}</span>}
                    </>
                  }
                >
                  {current === null ? (
                    <span className="muted">None now</span>
                  ) : (
                    <>
                      Now <Coins copper={current} />
                    </>
                  )}
                  <small>
                    {reachedAt && (
                      <button
                        className="link"
                        disabled={again.isPending}
                        onClick={() => again.mutate({ itemId: item.id, side, price })}
                      >
                        Watch again
                      </button>
                    )}
                    <button className="link" disabled={remove.isPending} onClick={() => remove.mutate(id)}>
                      Remove
                    </button>
                  </small>
                </TradeRow>
              ))}
            </ul>
          ) : (
            <p className="muted">Look up an item, then choose "Watch the price".</p>
          )
        }
      </Loaded>
    </Card>
  );
}
