import { useState } from "react";
import { ItemPanel } from "../components/ItemPanel";
import { Card, Loaded, Notice, PageTitle, Pills, Slots } from "../components/ui";
import { usePlayerData } from "../lib/api";
import type { Stack } from "../lib/types";

interface StorageData {
  problem: string | null;
  bank: (Stack | null)[];
  shared: (Stack | null)[];
  materials: { id: number; name: string; items: Stack[] }[];
}
type Tab = "bank" | "materials" | "shared";
const BANK_TAB = 30;

const chunks = <T,>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

export function Storage() {
  const query = usePlayerData<StorageData>("/storage");
  const [tab, setTab] = useState<Tab>("bank");
  const [itemId, setItemId] = useState<number | null>(null);
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const grid = (slots: (Stack | null)[]) => (
    <Slots
      slots={slots}
      selected={itemId}
      onSelect={(item) => setItemId(item.id)}
      dimmed={(item) => Boolean(needle) && !item.name.toLowerCase().includes(needle)}
    />
  );
  return (
    <>
      <PageTitle>Bank & storage</PageTitle>
      <Loaded query={query}>
        {(data) => (
          <>
            {data.problem && <Notice>{data.problem}</Notice>}
            <div className="with-panel">
              <Card>
                <div className="card-head">
                  <Pills
                    label="Storage"
                    value={tab}
                    onChange={setTab}
                    options={[
                      ["bank", "Bank"],
                      ["materials", "Materials"],
                      ["shared", "Shared slots"],
                    ]}
                  />
                  <input
                    type="search"
                    aria-label="Highlight items"
                    placeholder="Highlight items"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                </div>
                {tab === "bank" &&
                  chunks(data.bank, BANK_TAB).map((slots, i) => (
                    <div key={i} className="bag">
                      <h3>Tab {i + 1}</h3>
                      {grid(slots)}
                    </div>
                  ))}
                {tab === "materials" &&
                  data.materials.map((group) => (
                    <div key={group.id} className="bag">
                      <h3>{group.name}</h3>
                      {grid(group.items)}
                    </div>
                  ))}
                {tab === "shared" &&
                  (data.shared.length ? (
                    grid(data.shared)
                  ) : (
                    <p className="muted">You don't have any shared inventory slots.</p>
                  ))}
              </Card>
              <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}
