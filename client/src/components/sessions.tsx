import { useState, type ReactNode } from "react";
import { usePlayerData, serverNow } from "../lib/api";
import { clock, number, roughly, wikiUrl } from "../lib/format";
import type { ItemChange, PlaySession } from "../lib/types";
import { ItemCard, hoverCard } from "./HoverCard";
import { Coins, Icon, ItemIcon, Loaded } from "./ui";

const FEW = 18;

const signed = (value: number, content: ReactNode) => (
  <span className={`change ${value > 0 ? "up" : ""}`}>
    {value > 0 ? "+" : value < 0 ? "−" : ""}
    {content}
  </span>
);
export const Change = ({ value }: { value: number }) => signed(value, number(Math.abs(value)));
export const CoinChange = ({ value }: { value: number }) => signed(value, <Coins copper={Math.abs(value)} />);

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

export function SessionSummary({ session }: { session: PlaySession }) {
  return (
    <dl className="stats session-stats">
      <div>
        <dt>Played</dt>
        <dd>{roughly(session.playedSeconds * 1000)}</dd>
      </div>
      <div>
        <dt>Gold</dt>
        <dd>
          <CoinChange value={session.coins} />
        </dd>
      </div>
      {session.points !== 0 && (
        <div>
          <dt>Achievement points</dt>
          <dd>
            <Change value={session.points} />
          </dd>
        </div>
      )}
      {session.masteryPoints !== 0 && (
        <div>
          <dt>Mastery points</dt>
          <dd>
            <Change value={session.masteryPoints} />
          </dd>
        </div>
      )}
    </dl>
  );
}

export const CurrencyChanges = ({ session }: { session: PlaySession }) =>
  session.currencies.length > 0 && (
    <ul className="gains">
      {session.currencies.map((c) => (
        <li key={c.id}>
          <Icon src={c.icon} name={c.name} size={24} />
          <span>{c.name}</span>
          <Change value={c.change} />
        </li>
      ))}
    </ul>
  );

function Items({ title, items }: { title: string; items: ItemChange[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul className="gains">
        {(all ? items : items.slice(0, FEW)).map((item) => (
          <li key={item.id}>
            <ItemIcon item={item} size={28} />
            <a
              href={wikiUrl(item.name)}
              target="_blank"
              rel="noreferrer"
              {...hoverCard(() => <ItemCard item={item} />, { tap: true })}
            >
              {item.name}
            </a>
            <Change value={item.change} />
          </li>
        ))}
      </ul>
      {items.length > FEW && (
        <button className="link" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </section>
  );
}

export function SessionItems({ id }: { id: string }) {
  const query = usePlayerData<{ items: ItemChange[] }>(`/sessions/${id}`);
  return (
    <Loaded query={query}>
      {({ items }) => (
        <>
          <Items title="Items gained" items={items.filter((item) => item.change > 0)} />
          <Items title="Used, sold or salvaged" items={items.filter((item) => item.change < 0)} />
        </>
      )}
    </Loaded>
  );
}
