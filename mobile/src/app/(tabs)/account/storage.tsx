import { useMemo, useState } from "react";
import type { Stack } from "@shared/types";
import { useOpenItem } from "@/components/ItemSheet";
import { ListScreen, Screen } from "@/components/Screen";
import { Card, Loaded, Muted, Pills, Problem, SearchInput, Slots } from "@/components/ui";
import { usePlayerData } from "@/lib/api";

interface StorageData {
  problem: string | null;
  bank: (Stack | null)[];
  shared: (Stack | null)[];
  materials: { id: number; name: string; items: Stack[] }[];
}
type Tab = "bank" | "materials" | "shared";
interface Group {
  key: string;
  title: string;
  slots: (Stack | null)[];
}
const TITLE = "Bank & storage";
const BANK_TAB = 30;

function groupsOf({ bank, shared, materials }: StorageData, tab: Tab): Group[] {
  if (tab === "materials")
    return materials.map(({ id, name, items }) => ({ key: `m${id}`, title: name, slots: items }));
  if (tab === "shared") return shared.length ? [{ key: "shared", title: "Shared inventory slots", slots: shared }] : [];
  return Array.from({ length: Math.ceil(bank.length / BANK_TAB) }, (_, i) => ({
    key: `b${i}`,
    title: `Tab ${i + 1}`,
    slots: bank.slice(i * BANK_TAB, (i + 1) * BANK_TAB),
  }));
}

export default function Storage() {
  const query = usePlayerData<StorageData>("/storage");
  if (query.data) return <Contents data={query.data} />;
  return (
    <Screen title={TITLE}>
      <Loaded query={query}>{() => null}</Loaded>
    </Screen>
  );
}

function Contents({ data }: { data: StorageData }) {
  const [tab, setTab] = useState<Tab>("bank");
  const [filter, setFilter] = useState("");
  const open = useOpenItem();
  const needle = filter.trim().toLowerCase();
  const matches = (item: Stack | null) => Boolean(item?.name.toLowerCase().includes(needle));
  const groups = useMemo(() => groupsOf(data, tab), [data, tab]);
  // Groups without a match would only be in the way.
  const shown = needle ? groups.filter(({ slots }) => slots.some(matches)) : groups;
  return (
    <ListScreen
      title={TITLE}
      data={shown}
      keyOf={({ key }) => key}
      header={
        <>
          <Problem>{data.problem}</Problem>
          <Card>
            <Pills
              even
              label="Storage"
              value={tab}
              onChange={setTab}
              options={[
                ["bank", "Bank"],
                ["materials", "Materials"],
                ["shared", "Shared"],
              ]}
            />
            <SearchInput label="Find an item" value={filter} onChangeText={setFilter} />
          </Card>
        </>
      }
      render={({ title, slots }) => (
        <Card title={title}>
          <Slots slots={slots} onSelect={open} dimmed={(item) => Boolean(needle) && !matches(item)} />
        </Card>
      )}
      empty={
        <Card>
          <Muted>
            {needle
              ? "Nothing here by that name."
              : tab === "shared"
                ? "You don't have any shared inventory slots."
                : "Nothing to show here yet."}
          </Muted>
        </Card>
      }
    />
  );
}
