import { number } from "../lib/format";
import { usePlayerData } from "../lib/api";
import type { ItemDetail } from "../lib/types";
import { PriceWatches } from "./watches";
import { Coins, ItemIcon, Loaded, WikiLink, rarityClass } from "./ui";

export function ItemPanel({ itemId, onClose }: { itemId: number | null; onClose(): void }) {
  if (!itemId)
    return (
      <aside className="card item-panel hint">
        <p className="muted">Pick an item to see what it's worth and where else you keep it.</p>
      </aside>
    );
  return (
    <aside className="card item-panel" aria-label="Item details">
      <Details itemId={itemId} onClose={onClose} />
    </aside>
  );
}

function Details({ itemId, onClose }: { itemId: number; onClose(): void }) {
  const query = usePlayerData<ItemDetail>(`/items/${itemId}`);
  const price = (value: number | null | undefined) => (value ? <Coins copper={value} /> : "None");
  return (
    <>
      <button className="link close" onClick={onClose}>
        Close
      </button>
      <Loaded query={query}>
        {({ item, total, places, price: tradingPost, vendorValue }) => (
          <>
            <div className="item-head">
              <ItemIcon item={item} size={56} />
              <div>
                <h2 className={rarityClass(item.rarity)}>{item.name}</h2>
                <small>
                  {item.rarity} {item.type.toLowerCase()}
                  {item.level > 0 && `, level ${item.level}`}
                </small>
              </div>
            </div>
            {item.description && <p className="description">{item.description}</p>}
            <dl className="facts">
              <div>
                <dt>You have</dt>
                <dd>{number(total)}</dd>
              </div>
              {tradingPost ? (
                <>
                  <div>
                    <dt>Highest buy offer</dt>
                    <dd>{price(tradingPost.buy)}</dd>
                  </div>
                  <div>
                    <dt>Lowest listing</dt>
                    <dd>{price(tradingPost.sell)}</dd>
                  </div>
                </>
              ) : (
                <div>
                  <dt>Trading Post</dt>
                  <dd>Not sold there</dd>
                </div>
              )}
              {vendorValue && (
                <div>
                  <dt>Vendor pays</dt>
                  <dd>
                    <Coins copper={vendorValue} />
                  </dd>
                </div>
              )}
            </dl>
            {places.length > 0 && (
              <ul className="places">
                {places.map(({ place, count }) => (
                  <li key={place}>
                    <span>{place}</span>
                    <b>{number(count)}</b>
                  </li>
                ))}
              </ul>
            )}
            {tradingPost && <PriceWatches key={item.id} itemId={item.id} price={tradingPost} />}
            <WikiLink title={item.name}>Open on the wiki</WikiLink>
          </>
        )}
      </Loaded>
    </>
  );
}
