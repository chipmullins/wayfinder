import { useMutation } from "@tanstack/react-query";
import { useDeferredValue, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ItemCard, hoverCard } from "../components/HoverCard";
import { ItemPanel } from "../components/ItemPanel";
import {
  Card,
  Coins,
  Icon,
  ItemIcon,
  Loaded,
  Notice,
  PageTitle,
  Problem,
  WikiLink,
  rarityClass,
} from "../components/ui";
import { api, queryClient, usePlayerData, useSelected } from "../lib/api";
import { number } from "../lib/format";
import type { GoalDetail, GoalItem, GoalOption, GoalStep, GoalSummary, Item } from "../lib/types";

/** Rounds down, so nothing says 100% before it's done. */
const percentDone = (progress: number) => Math.floor(progress * 100);

const reload = () => queryClient.invalidateQueries({ queryKey: ["player"] });

const Progress = ({ value, name }: { value: number; name: string }) => (
  <div className="progress">
    <div
      className="bar"
      role="progressbar"
      aria-label={`${name} progress`}
      aria-valuenow={percentDone(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${percentDone(value)}%` }} />
    </div>
    <span className="progress-count">{percentDone(value)}%</span>
  </div>
);

export function Goals() {
  const query = usePlayerData<{ problem: string | null; goals: GoalSummary[] }>("/goals");
  return (
    <>
      <PageTitle note="Pick a legendary or anything else you can craft. Mistlog counts what you already own and works out the rest.">
        Goals
      </PageTitle>
      <Loaded query={query}>
        {({ problem, goals }) => (
          <>
            <Problem>{problem}</Problem>
            {goals.length > 0 && (
              <ul className="goals">
                {goals.map((goal) => (
                  <li key={goal.id}>
                    <Link className="card goal" to={`/goals/${goal.id}`}>
                      <ItemIcon item={goal.item} size={52} />
                      <div>
                        <strong className={rarityClass(goal.item.rarity)}>
                          {goal.quantity > 1 && `${number(goal.quantity)} `}
                          {goal.item.name}
                        </strong>
                        <Progress value={goal.progress} name={goal.item.name} />
                        <small>
                          {goal.cost > 0 ? (
                            <>
                              About <Coins copper={goal.cost} /> to go
                            </>
                          ) : (
                            "Nothing left to buy"
                          )}
                        </small>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {goals.length > 1 && (
              <p className="muted">Each goal counts everything you own, so two goals can lean on the same materials.</p>
            )}
            <Picker />
          </>
        )}
      </Loaded>
    </>
  );
}

function Picker() {
  const { account } = useSelected();
  const navigate = useNavigate();
  const [text, setText] = useState("");
  const search = useDeferredValue(text.trim());
  const isSearch = search.length >= 2;
  const results = usePlayerData<{ items: Item[] }>(`/goals/items?q=${encodeURIComponent(isSearch ? search : "")}`);
  const add = useMutation({
    mutationFn: (itemId: number) => api<{ id: string }>(`/accounts/${account.id}/goals`, "POST", { itemId }),
    onSuccess: ({ id }) => {
      void reload();
      navigate(`/goals/${id}`);
    },
  });
  return (
    <Card
      title="Add a goal"
      aside={
        <input
          type="search"
          maxLength={80}
          aria-label="Find an item to plan"
          placeholder="Find any craftable item"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      }
    >
      {add.isError && <Notice tone="error">{add.error.message}</Notice>}
      <Loaded query={results}>
        {({ items }) =>
          items.length ? (
            <>
              <h3>{isSearch ? "Matching items" : "Legendaries"}</h3>
              <ul className="goal-picks">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      disabled={add.isPending}
                      {...hoverCard(() => <ItemCard item={item} />)}
                      onClick={() => add.mutate(item.id)}
                    >
                      <ItemIcon item={item} size={36} />
                      <span>
                        <strong className={rarityClass(item.rarity)}>{item.name}</strong>
                        <small>{item.type}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">
              {isSearch
                ? "Nothing craftable by that name."
                : "Mistlog is still collecting recipes. This takes a minute or two the first time, so check back shortly."}
            </p>
          )
        }
      </Loaded>
    </Card>
  );
}

export function GoalPage() {
  const { goalId } = useParams();
  const query = usePlayerData<GoalDetail>(`/goals/${goalId}`);
  return (
    <>
      <Link className="back" to="/goals">
        All goals
      </Link>
      <Loaded query={query}>{(goal) => <Goal key={goal.id} goal={goal} />}</Loaded>
    </>
  );
}

function Goal({ goal }: { goal: GoalDetail }) {
  const { account } = useSelected();
  const navigate = useNavigate();
  const [itemId, setItemId] = useState<number | null>(null);
  const path = `/accounts/${account.id}/goals/${goal.id}`;
  const change = useMutation({ mutationFn: (body: object) => api(path, "PATCH", body), onSuccess: reload });
  const remove = useMutation({
    mutationFn: () => api(path, "DELETE"),
    onSuccess: () => {
      void reload();
      navigate("/goals");
    },
  });
  const items = new Map(goal.items.map((item) => [item.id, item]));
  const { coin } = goal;
  return (
    <>
      <PageTitle>{goal.item.name}</PageTitle>
      <Card>
        <div className="goal-head">
          <ItemIcon item={goal.item} size={64} />
          <div>
            <Progress value={goal.progress} name={goal.item.name} />
            <dl className="facts">
              <div>
                <dt>Cost to finish</dt>
                <dd>
                  <Coins copper={goal.cost} />
                </dd>
              </div>
              {coin !== null && goal.cost > 0 && (
                <div>
                  <dt>{coin >= goal.cost ? "Left over" : "Still short"}</dt>
                  <dd>
                    <Coins copper={Math.abs(coin - goal.cost)} />
                  </dd>
                </div>
              )}
              {goal.buyInstead && (
                <div>
                  <dt>Buying it finished</dt>
                  <dd>
                    <Coins copper={goal.buyInstead} />
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
        <div className="goal-actions">
          <Quantity value={goal.quantity} onChange={(quantity) => change.mutate({ quantity })} />
          <WikiLink title={goal.item.name} />
          <button className="button small danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
            Remove goal
          </button>
        </div>
        {(change.error ?? remove.error) && <Notice tone="error">{(change.error ?? remove.error)!.message}</Notice>}
      </Card>
      <div className="with-panel">
        <div className="stack">
          <Card title="Still to get">
            <div className="goal-needs">
              <section>
                <h3>Buy on the Trading Post</h3>
                {goal.shopping.length ? (
                  <ul>
                    {goal.shopping.map(({ id, count, each }) => (
                      <NeedRow key={id} item={items.get(id)!} count={count} onSelect={setItemId}>
                        <Coins copper={count * each} />
                      </NeedRow>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Nothing left to buy.</p>
                )}
              </section>
              <div className="stack">
                <section>
                  <h3>Spend at vendors</h3>
                  {goal.vendorCoin > 0 || goal.currencies.length ? (
                    <ul>
                      {goal.vendorCoin > 0 && (
                        <li>
                          <span className="goal-need">
                            <span>Coin</span>
                          </span>
                          <b>
                            <Coins copper={goal.vendorCoin} />
                          </b>
                        </li>
                      )}
                      {goal.currencies.map(({ id, name, icon, need, have }) => (
                        <li key={id} className={have >= need ? "done" : ""}>
                          <span className="goal-need">
                            <Icon src={icon} name={name} size={28} />
                            <span>{name}</span>
                          </span>
                          <b>
                            {number(have)}/{number(need)}
                          </b>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No currencies needed.</p>
                  )}
                </section>
                <section>
                  <h3>Earn by playing</h3>
                  {goal.earn.length ? (
                    <ul>
                      {goal.earn.map(({ id, count }) => (
                        <NeedRow key={id} item={items.get(id)!} count={count} onSelect={setItemId}>
                          <WikiLink title={items.get(id)!.name}>How</WikiLink>
                        </NeedRow>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Nothing left to earn.</p>
                  )}
                </section>
              </div>
            </div>
          </Card>
          <Card
            title="The whole recipe"
            aside={<span className="muted">{change.isPending ? "Updating…" : "Prices are the lowest listings"}</span>}
          >
            <ul className="goal-tree">
              {goal.plan.parts.map((step) => (
                <StepRow
                  key={`${step.kind}${step.id}`}
                  step={step}
                  items={items}
                  depth={0}
                  busy={change.isPending}
                  onSelect={setItemId}
                  onChoose={(id, key) => change.mutate({ choice: { itemId: id, key } })}
                />
              ))}
            </ul>
          </Card>
        </div>
        <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
      </div>
    </>
  );
}

function Quantity({ value, onChange }: { value: number; onChange(quantity: number): void }) {
  const [text, setText] = useState(String(value));
  const save = () => {
    const quantity = Math.min(250, Math.max(1, Math.floor(Number(text)) || value));
    setText(String(quantity));
    if (quantity !== value) onChange(quantity);
  };
  return (
    <label className="quantity">
      How many{" "}
      <input
        type="number"
        min={1}
        max={250}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
        }}
      />
    </label>
  );
}

const NeedRow = ({
  item,
  count,
  onSelect,
  children,
}: {
  item: GoalItem;
  count: number;
  onSelect(id: number): void;
  children: ReactNode;
}) => (
  <li>
    <button className="goal-need" {...hoverCard(() => <ItemCard item={item} />)} onClick={() => onSelect(item.id)}>
      <ItemIcon item={item} size={28} />
      <span>
        {number(count)} <span className={rarityClass(item.rarity)}>{item.name}</span>
      </span>
    </button>
    <b>{children}</b>
  </li>
);

interface StepProps {
  step: GoalStep;
  items: Map<number, GoalItem>;
  depth: number;
  busy: boolean;
  onSelect(id: number): void;
  onChoose(id: number, key: string): void;
}

function StepRow({ step, items, depth, busy, onSelect, onChoose }: StepProps) {
  const [open, setOpen] = useState(depth === 0);
  const item = step.kind === "item" ? items.get(step.id)! : null;
  const name = item?.name ?? step.name ?? "";
  const done = !step.missing;
  const hasParts = step.parts.length > 0;
  return (
    <li>
      <div className={`goal-step ${done ? "done" : ""}`}>
        {hasParts ? (
          <button className="twist" aria-expanded={open} aria-label={`Parts of ${name}`} onClick={() => setOpen(!open)}>
            {open ? "–" : "+"}
          </button>
        ) : (
          <span className="twist" aria-hidden="true">
            {done ? "✓" : ""}
          </span>
        )}
        {item ? (
          <button
            className="goal-need"
            {...hoverCard(() => <ItemCard item={item} />)}
            onClick={() => onSelect(item.id)}
          >
            <ItemIcon item={item} size={32} />
            <span>
              <strong className={rarityClass(item.rarity)}>{name}</strong>
              <small>{describe(step, item)}</small>
            </span>
          </button>
        ) : (
          <span className="goal-need">
            <Icon src={step.icon} name={name} size={32} />
            <strong>{name}</strong>
          </span>
        )}
        {step.options && step.chosen && !done && (
          <select
            aria-label={`How to get ${name}`}
            value={step.chosen}
            disabled={busy}
            onChange={(e) => onChoose(step.id, e.target.value)}
          >
            {step.options.map((option) => (
              <option key={option.key} value={option.key}>
                {optionLabel(option)}
              </option>
            ))}
          </select>
        )}
        <b className="goal-count">
          {step.isCoin ? <Coins copper={step.need} /> : `${number(step.have)}/${number(step.need)}`}
        </b>
      </div>
      {hasParts && open && (
        <ul>
          {step.parts.map((part) => (
            <StepRow
              key={`${part.kind}${part.id}`}
              step={part}
              items={items}
              depth={depth + 1}
              busy={busy}
              onSelect={onSelect}
              onChoose={onChoose}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function describe(step: GoalStep, item: GoalItem): ReactNode {
  if (!step.missing)
    return step.have ? `In ${item.places.map(({ place }) => place).join(", ")}` : "Left over from another part";
  const times = step.times ?? 1;
  switch (step.method) {
    case "buy":
      return (
        <>
          Buy {number(step.missing)} for <Coins copper={step.missing * (step.each ?? 0)} />
        </>
      );
    case "craft":
      return `Craft ${number(times)}×${step.disciplines?.length ? `, ${step.disciplines.length > 3 ? "any discipline" : step.disciplines.join(" or ")}${step.rating ? ` ${step.rating}` : ""}` : ""}`;
    case "forge":
      return step.average
        ? `Mystic Forge, about ${number(times)} tries (${Math.round(step.average * 100)}% each on average)`
        : `Mystic Forge${times > 1 ? `, ${number(times)}×` : ""}`;
    case "vendor":
      return `Buy from a vendor${times > 1 ? `, ${number(times)}×` : ""}`;
    default:
      return "Earn it by playing";
  }
}

const NAMES = {
  buy: "Trading Post",
  craft: "Craft it",
  forge: "Mystic Forge",
  vendor: "Vendor",
  earn: "Earn it",
  have: "",
};

const inCoin = (copper: number) =>
  [
    [Math.floor(copper / 10_000), "g"],
    [Math.floor(copper / 100) % 100, "s"],
    [copper % 100, "c"],
  ]
    .filter(([amount]) => amount)
    .map(([amount, unit]) => `${number(amount as number)}${unit}`)
    .join(" ");

function optionLabel({ method, count, price }: GoalOption): string {
  if (!price) return NAMES[method];
  const cost = price
    .map((part) => (part.isCoin ? inCoin(part.count) : `${number(part.count)} ${part.name}`))
    .join(" + ");
  return `Vendor: ${count > 1 ? `${number(count)} for ` : ""}${cost}`;
}
