import { useState } from "react";
import type { Check, Dailies, Vault } from "../lib/types";
import { Bar, Card, Notice, Pills } from "./ui";

type VaultTab = keyof Dailies["vault"];

export const Tick = ({ done }: { done: boolean }) => (
  <svg className={`tick ${done ? "on" : ""}`} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    {done && <path d="M7 12l3.5 3.5L17 9" />}
  </svg>
);

export function VaultList({ vault, period }: { vault: Vault; period: string }) {
  return (
    <>
      {!vault.current && <Notice>This list is from before the last reset. Log in to the game to get {period}.</Notice>}
      {vault.needed !== null && vault.done !== null && (
        <div className="vault-bonus">
          <span>
            {vault.bonusClaimed
              ? "Bonus claimed"
              : `Finish ${vault.needed} for a bonus${vault.bonus ? ` of ${vault.bonus} Astral Acclaim` : ""}`}
          </span>
          <Bar value={Math.min(vault.done, vault.needed)} max={vault.needed} label="Bonus progress" tone="violet" />
        </div>
      )}
      <ul className="objectives">
        {vault.objectives.map((objective) => {
          const done = objective.current >= objective.max;
          return (
            <li key={objective.id} className={done ? "done" : ""}>
              <div>
                <span className="tag">{objective.track}</span>
                <span>{objective.title}</span>
                <span className="acclaim">
                  {done && !objective.claimed ? "Ready to claim" : `+${objective.acclaim}`}
                </span>
              </div>
              <Bar
                value={objective.current}
                max={objective.max}
                label={objective.title}
                tone={done ? "green" : "violet"}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function VaultCard({ vault }: { vault: Dailies["vault"] }) {
  const [tab, setTab] = useState<VaultTab>("daily");
  const shown = vault[tab];
  return (
    <Card
      title="Wizard's Vault"
      aside={
        <Pills
          label="Objectives"
          value={tab}
          onChange={setTab}
          options={[
            ["daily", "Daily"],
            ["weekly", "Weekly"],
            ["special", "Special"],
          ]}
        />
      }
    >
      {shown ? (
        <VaultList vault={shown} period={tab === "weekly" ? "this week's" : "today's"} />
      ) : (
        <p className="muted">No objectives yet. They show up after you log in to the game and Mistlog syncs.</p>
      )}
    </Card>
  );
}

export const ChecklistItems = ({ items }: { items: Check[] }) => (
  <ul className="checks">
    {items.map((item) => (
      <li key={item.id} className={item.done ? "done" : ""}>
        <Tick done={item.done} />
        {item.name}
        <span className="sr-only">{item.done ? ", done" : ", not done"}</span>
      </li>
    ))}
  </ul>
);

export function Checklist({ title, items }: { title: string; items: Check[] | null }) {
  if (!items) return null;
  return (
    <div className="checklist">
      <h3>
        {title}{" "}
        <span>
          {items.filter((item) => item.done).length}/{items.length}
        </span>
      </h3>
      <ChecklistItems items={items} />
    </div>
  );
}
