import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ItemCard, hoverCard } from "../components/HoverCard";
import { ItemPanel } from "../components/ItemPanel";
import { Card, Icon, ItemIcon, Loaded, PageTitle, WikiLink, rarityClass } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { number } from "../lib/format";
import type { Item, Place } from "../lib/types";

interface Results {
  items: (Item & { places: Place[] })[];
  achievements: { id: number; name: string; icon: string | null }[];
}

export function SearchPage() {
  const query = (useSearchParams()[0].get("q") ?? "").trim();
  return (
    <>
      <PageTitle
        note={<WikiLink title={query}>Search the wiki instead</WikiLink>}
      >{`Results for "${query}"`}</PageTitle>
      {query.length < 2 ? (
        <Card>
          <p className="muted">Type at least 2 letters.</p>
        </Card>
      ) : (
        <ResultList key={query} query={query} />
      )}
    </>
  );
}

function ResultList({ query }: { query: string }) {
  const results = usePlayerData<Results>(`/search?q=${encodeURIComponent(query)}`);
  const [itemId, setItemId] = useState<number | null>(null);
  return (
    <Loaded query={results}>
      {({ items, achievements }) => (
        <div className="with-panel">
          <div className="stack">
            <Card title="Your items">
              {items.length ? (
                <ul className="results">
                  {items.map((item) => (
                    <li key={item.id}>
                      <button {...hoverCard(() => <ItemCard item={item} />)} onClick={() => setItemId(item.id)}>
                        <ItemIcon item={item} size={36} />
                        <span>
                          <strong className={rarityClass(item.rarity)}>{item.name}</strong>
                          <small>{item.places.map((p) => `${p.place} (${number(p.count)})`).join(", ")}</small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">You don't have anything by that name.</p>
              )}
            </Card>
            <Card title="Achievements">
              {achievements.length ? (
                <ul className="results">
                  {achievements.map((a) => (
                    <li key={a.id}>
                      <Icon src={a.icon} name={a.name} size={36} />
                      <strong>{a.name}</strong>
                      <WikiLink title={a.name} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No achievements by that name.</p>
              )}
            </Card>
          </div>
          <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
        </div>
      )}
    </Loaded>
  );
}
