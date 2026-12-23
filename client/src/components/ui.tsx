import type { UseQueryResult } from "@tanstack/react-query";
import { Component, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { number, percent, wikiUrl } from "../lib/format";
import { serverNow } from "../lib/api";
import type { Ability, Currency, Item, Stack } from "../lib/types";
import { AbilityCard, ItemCard, hoverCard } from "./HoverCard";
import { Brushstroke, Loading } from "./Watercolor";

export function useNow(every = 1000): number {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const timer = setInterval(() => setNow(serverNow()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}

/** Keeps one broken page from taking the navigation down with it. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="card empty">
        <Notice tone="error">This page ran into a problem.</Notice>
        <button className="button" onClick={() => location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}

export function PageTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  const text = typeof children === "string" ? children : null;
  useEffect(() => {
    if (text) document.title = `${text} | Mistlog`;
  }, [text]);
  return (
    <header className="page-title">
      <h1>{children}</h1>
      <Brushstroke />
      {note && <p>{note}</p>}
    </header>
  );
}

export const Card = ({
  title,
  aside,
  children,
  className = "",
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) => (
  <section className={`card ${className}`}>
    {(title || aside) && (
      <div className="card-head">
        {title && <h2>{title}</h2>}
        {aside}
      </div>
    )}
    {children}
  </section>
);

export const Notice = ({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "error" }) => (
  <p className={`notice ${tone}`} role={tone === "error" ? "alert" : "status"}>
    {children}
  </p>
);

export function Loaded<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    return (
      <div className="card empty">
        <Notice tone="error">{query.error.message}</Notice>
        <button className="button" onClick={() => void query.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  return <Loading />;
}

export const Bar = ({ value, max, label, tone = "" }: { value: number; max: number; label: string; tone?: string }) => (
  <div className="progress">
    <div
      className={`bar ${tone}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <span style={{ width: `${percent(value, max)}%` }} />
    </div>
    <span className="progress-count">
      {number(value)}/{number(max)}
    </span>
  </div>
);

export function Pills<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [NoInfer<T>, ReactNode][];
  value: T;
  onChange(value: NoInfer<T>): void;
}) {
  return (
    <div className="pills" role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function Icon({ src, name, size = 40 }: { src: string | null; name: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return src && !failed ? (
    <img className="icon" src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className="icon letter" style={{ width: size, height: size }} aria-hidden="true">
      {name.charAt(0)}
    </span>
  );
}

export const rarityClass = (rarity: string) => `rarity-${rarity.toLowerCase()}`;

export const ItemIcon = ({ item, size = 40 }: { item: Item; size?: number }) => (
  <span className={`item-frame ${rarityClass(item.rarity)}`}>
    <Icon src={item.icon} name={item.name} size={size} />
  </span>
);

export function Slots({
  slots,
  selected,
  onSelect,
  dimmed,
}: {
  slots: (Stack | null)[];
  selected?: number | null;
  onSelect(item: Stack): void;
  dimmed?: (item: Stack) => boolean;
}) {
  return (
    <div className="slots">
      {slots.map((slot, i) =>
        slot ? (
          <button
            key={i}
            className={`slot ${rarityClass(slot.rarity)} ${dimmed?.(slot) || !slot.count ? "dim" : ""}`}
            aria-label={`${slot.name}, ${number(slot.count)}`}
            aria-pressed={selected === slot.id}
            {...hoverCard(() => <ItemCard item={slot} />)}
            onClick={() => onSelect(slot)}
          >
            <Icon src={slot.icon} name={slot.name} size={48} />
            {slot.count !== 1 && <span className="count">{number(slot.count)}</span>}
          </button>
        ) : (
          <span key={i} className="slot vacant" aria-hidden="true" />
        ),
      )}
    </div>
  );
}

export const AbilityIcon = ({ ability, size = 40 }: { ability: Ability | null; size?: number }) =>
  ability ? (
    <a
      className="ability"
      href={wikiUrl(ability.name)}
      target="_blank"
      rel="noreferrer"
      {...hoverCard(() => <AbilityCard ability={ability} />, { tap: true })}
      aria-label={`${ability.name} on the wiki`}
    >
      <Icon src={ability.icon} name={ability.name} size={size} />
    </a>
  ) : (
    <span className="ability vacant" style={{ width: size, height: size }} />
  );

export function Coins({ copper }: { copper: number }) {
  const parts: [string, number][] = [
    ["gold", Math.floor(copper / 10_000)],
    ["silver", Math.floor(copper / 100) % 100],
    ["copper", copper % 100],
  ];
  const first = parts.findIndex(([, amount]) => amount > 0);
  return (
    <span className="coins">
      {parts.slice(first < 0 ? 2 : first).map(([metal, amount]) => (
        <span key={metal} className={metal}>
          {number(amount)}
          <abbr title={metal}>{metal.charAt(0)}</abbr>
        </span>
      ))}
    </span>
  );
}

/** Explains why part of a page is empty, with a link when a new key would fix it. */
export const Problem = ({ children }: { children: string | null }) =>
  children && (
    <Notice>
      {children}
      {children.includes("permission") && (
        <>
          {" "}
          <Link to="/connect">Connect a new key</Link> to fix that.
        </>
      )}
    </Notice>
  );

export const CurrencyRow = ({ currency }: { currency: Currency }) => (
  <li className="currency" title={currency.description}>
    <Icon src={currency.icon} name={currency.name} size={28} />
    <span>
      <small>{currency.name}</small>
      <strong>{currency.isCoin ? <Coins copper={currency.amount} /> : number(currency.amount)}</strong>
    </span>
  </li>
);

export const WikiLink = ({ title, children = "Wiki" }: { title: string; children?: ReactNode }) => (
  <a className="wiki" href={wikiUrl(title)} target="_blank" rel="noreferrer">
    {children}
    <span className="sr-only"> page for {title}, opens in a new tab</span>
  </a>
);
