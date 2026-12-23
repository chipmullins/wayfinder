import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useLocation } from "react-router-dom";
import { number } from "../lib/format";
import type { Ability, Gear, Item, ItemDetails, Stack } from "../lib/types";
import { Icon, ItemIcon, rarityClass } from "./ui";

const CARD_ID = "hover-card";
const GAP = 10;
const EDGE = 8;

interface Shown {
  anchor: HTMLElement;
  content: ReactNode;
}
let shown: Shown | null = null;
/** True between a first tap and the click it causes. */
let tapped = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

function show(next: Shown | null) {
  shown?.anchor.removeAttribute("aria-describedby");
  next?.anchor.setAttribute("aria-describedby", CARD_ID);
  shown = next;
  listeners.forEach((listener) => listener());
}

/**
 * Spread onto anything that should explain itself on hover or keyboard focus.
 * With `tap`, the first tap on a touch screen shows the card and the second follows the link.
 */
export function hoverCard(content: () => ReactNode, { tap = false } = {}) {
  return {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "touch") show({ anchor: e.currentTarget, content: content() });
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType !== "touch" && shown?.anchor === e.currentTarget) show(null);
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      tapped = tap && e.pointerType === "touch" && shown?.anchor !== e.currentTarget;
    },
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (!tapped) return;
      tapped = false;
      e.preventDefault();
      show({ anchor: e.currentTarget, content: content() });
    },
    onFocus: (e: FocusEvent<HTMLElement>) => {
      if (e.currentTarget.matches(":focus-visible")) show({ anchor: e.currentTarget, content: content() });
    },
    onBlur: (e: FocusEvent<HTMLElement>) => {
      if (shown?.anchor === e.currentTarget) show(null);
    },
  };
}

export function HoverCardLayer() {
  const current = useSyncExternalStore(subscribe, () => shown);
  const { pathname } = useLocation();
  const card = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => () => show(null), [pathname]);

  useLayoutEffect(() => {
    if (!current || !card.current) return setSpot(null);
    const anchor = current.anchor.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = card.current;
    const { clientWidth, clientHeight } = document.documentElement;
    const right = anchor.right + GAP;
    const left = right + width + EDGE <= clientWidth ? right : anchor.left - GAP - width;
    if (left >= EDGE) {
      setSpot({ left, top: Math.max(EDGE, Math.min(anchor.top, clientHeight - height - EDGE)) });
      return;
    }
    // No room at either side, so go below, or above when that's cut off.
    const below = anchor.bottom + GAP;
    const top = below + height + EDGE <= clientHeight ? below : Math.max(EDGE, anchor.top - GAP - height);
    setSpot({ left: Math.max(EDGE, Math.min(anchor.left, clientWidth - width - EDGE)), top });
  }, [current]);

  useEffect(() => {
    if (!current) return;
    const close = () => show(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onPointer = (e: globalThis.PointerEvent) => {
      if (!current.anchor.contains(e.target as Node)) close();
    };
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [current]);

  if (!current) return null;
  return (
    <div
      ref={card}
      id={CARD_ID}
      role="tooltip"
      className="hover-card"
      style={spot ?? { left: 0, top: 0, visibility: "hidden" }}
    >
      {current.content}
    </div>
  );
}

const Attributes = ({ details }: { details: ItemDetails }) =>
  details.attributes.length > 0 && (
    <dl className="hover-attributes">
      {details.attributes.map(({ name, value }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );

const Lines = ({ lines, className }: { lines: string[]; className: string }) =>
  lines.length > 0 && (
    <ul className={className}>
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );

const Bonuses = ({ bonuses, worn = 0 }: { bonuses: string[]; worn?: number }) =>
  bonuses.length > 0 && (
    <ol className="hover-bonuses">
      {bonuses.map((bonus, i) => (
        <li key={i} className={worn && i >= worn ? "off" : ""}>
          {bonus}
        </li>
      ))}
    </ol>
  );

const ItemHead = ({ item, name = item.name, note }: { item: Item; name?: string; note?: string }) => (
  <header>
    <ItemIcon item={item} size={40} />
    <div>
      <strong className={rarityClass(item.rarity)}>{name}</strong>
      <small>{note ?? `${item.rarity} ${item.type.toLowerCase()}${item.level ? `, level ${item.level}` : ""}`}</small>
    </div>
  </header>
);

export const ItemCard = ({ item }: { item: Item | Stack }) => (
  <>
    <ItemHead item={item} />
    <Attributes details={item.details} />
    <Lines lines={item.details.effects} className="hover-effects" />
    <Bonuses bonuses={item.details.bonuses} />
    {item.description && <p>{item.description}</p>}
    {"count" in item && item.count > 1 && (
      <p>
        {number(item.count)} in this stack{item.charges ? `, ${number(item.charges)} charges` : ""}
      </p>
    )}
    <Lines lines={item.details.notes} className="hover-notes" />
  </>
);

export const GearCard = ({ item }: { item: Gear }) => (
  <>
    <ItemHead item={item} name={gearName(item)} />
    <Attributes details={item.details} />
    <Lines lines={item.details.effects} className="hover-effects" />
    {item.upgrades.map((upgrade) => (
      <section key={upgrade.id}>
        <Icon src={upgrade.icon} name={upgrade.name} size={24} />
        <div>
          <strong className={rarityClass(upgrade.rarity)}>
            {upgrade.name}
            {upgrade.details.bonuses.length > 0
              ? ` (${Math.min(upgrade.worn, 6)}/6)`
              : upgrade.count > 1 && ` ×${upgrade.count}`}
          </strong>
          <Lines lines={upgrade.details.effects} className="hover-effects" />
          <Attributes details={upgrade.details} />
          <Bonuses bonuses={upgrade.details.bonuses} worn={upgrade.worn} />
        </div>
      </section>
    ))}
    {item.description && <p>{item.description}</p>}
    <Lines lines={item.details.notes} className="hover-notes" />
  </>
);

/** Gear with a chosen stat set is known by it, as in "Berserker's Perfected Envoy Cowl". */
export const gearName = ({ name, stats }: Gear) => (stats && !name.startsWith(stats) ? `${stats} ${name}` : name);

export const AbilityCard = ({ ability }: { ability: Ability }) => (
  <>
    <header>
      <Icon src={ability.icon} name={ability.name} size={40} />
      <div>
        <strong>{ability.name}</strong>
        <small>{ability.kind}</small>
      </div>
    </header>
    {ability.description && <p>{ability.description}</p>}
    {ability.facts.length > 0 && (
      <ul className="hover-facts">
        {ability.facts.map((fact) => (
          <li key={fact.text}>
            <Icon src={fact.icon} name={fact.text} size={22} />
            <span>
              {fact.text}
              {fact.value && (
                <>
                  : <b>{fact.value}</b>
                </>
              )}
              {fact.note && <small>{fact.note}</small>}
            </span>
          </li>
        ))}
      </ul>
    )}
    {ability.facts.some((fact) => fact.value?.includes(" / ")) && (
      <small>Two values usually mean it differs between PvE, PvP and WvW.</small>
    )}
  </>
);
