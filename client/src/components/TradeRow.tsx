import type { ReactNode } from "react";
import { number } from "../lib/format";
import type { Item } from "../lib/types";
import { ItemCard, hoverCard } from "./HoverCard";
import { ItemIcon, rarityClass } from "./ui";

export const TradeRow = ({
  item,
  count,
  note,
  selected,
  onSelect,
  children,
}: {
  item: Item;
  count: number;
  note: ReactNode;
  selected: boolean;
  onSelect(id: number): void;
  children: ReactNode;
}) => (
  <li>
    <button
      className="trade-item"
      aria-pressed={selected}
      {...hoverCard(() => <ItemCard item={item} />)}
      onClick={() => onSelect(item.id)}
    >
      <ItemIcon item={item} size={36} />
      <span>
        <strong className={rarityClass(item.rarity)}>
          {count > 1 && `${number(count)} × `}
          {item.name}
        </strong>
        <small>{note}</small>
      </span>
    </button>
    <div className="trade-worth">{children}</div>
  </li>
);
