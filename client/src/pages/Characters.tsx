import { useState } from "react";
import { Link, NavLink, Navigate, useParams } from "react-router-dom";
import { birthdayDate, ordinal } from "../components/birthdays";
import { GearCard, gearName, hoverCard } from "../components/HoverCard";
import { ItemPanel } from "../components/ItemPanel";
import {
  AbilityIcon,
  Card,
  Icon,
  ItemIcon,
  Loaded,
  Notice,
  PageTitle,
  Pills,
  Slots,
  WikiLink,
  rarityClass,
} from "../components/ui";
import { usePlayerData } from "../lib/api";
import { date, hours, number } from "../lib/format";
import type { CharacterDetail, CharacterSummary } from "../lib/types";

export function Characters() {
  const { name } = useParams();
  const query = usePlayerData<{ problem: string | null; characters: CharacterSummary[] }>("/characters");
  return (
    <>
      <PageTitle note={<Link to="/birthdays">See upcoming birthdays</Link>}>Characters</PageTitle>
      <Loaded query={query}>
        {({ problem, characters }) => {
          if (!name && characters[0])
            return <Navigate to={`/characters/${encodeURIComponent(characters[0].name)}`} replace />;
          return (
            <>
              {problem && <Notice>{problem}</Notice>}
              {!characters.length && !problem && (
                <Card>
                  <p className="muted">This account has no characters yet.</p>
                </Card>
              )}
              <nav className="character-tabs" aria-label="Characters">
                {characters.map((c) => (
                  <NavLink key={c.name} to={`/characters/${encodeURIComponent(c.name)}`}>
                    <Icon src={c.icon} name={c.name} size={36} />
                    <span>
                      <strong>{c.name}</strong>
                      <small>
                        {c.level} {c.race} {c.specialization ?? c.profession}
                      </small>
                    </span>
                  </NavLink>
                ))}
              </nav>
              {name && <Detail key={name} name={name} />}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

function Detail({ name }: { name: string }) {
  const query = usePlayerData<{ character: CharacterDetail }>(`/characters/${encodeURIComponent(name)}`);
  const [itemId, setItemId] = useState<number | null>(null);
  return (
    <Loaded query={query}>
      {({ character: c }) => (
        <>
          <div className="grid two">
            <div className="stack">
              <Card>
                <div className="profile">
                  <Icon src={c.icon} name={c.name} size={72} />
                  <div>
                    <h2>{c.name}</h2>
                    <p>
                      Level {c.level} {c.race} {c.profession}
                      {c.specialization && `, ${c.specialization}`}
                    </p>
                  </div>
                </div>
                <dl className="facts">
                  <div>
                    <dt>Played</dt>
                    <dd>{hours(c.age)}</dd>
                  </div>
                  <div>
                    <dt>Deaths</dt>
                    <dd>{number(c.deaths)}</dd>
                  </div>
                  <div>
                    <dt>Created</dt>
                    <dd>{date(c.created)}</dd>
                  </div>
                  <div>
                    <dt>{ordinal(c.birthday.turns)} birthday</dt>
                    <dd>{birthdayDate(c.birthday.at)}</dd>
                  </div>
                  <div>
                    <dt>Representing</dt>
                    <dd>{c.guild ?? "No guild"}</dd>
                  </div>
                </dl>
                {c.crafting.length > 0 && (
                  <ul className="tags">
                    {c.crafting.map((craft) => (
                      <li key={craft.discipline}>
                        {craft.discipline} {craft.rating}
                        {!craft.active && " (inactive)"}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Builds builds={c.builds} />
            </div>
            <Equipment tabs={c.equipment} />
          </div>
          <div className="with-panel">
            <Card
              title="Bags"
              aside={
                <span className="muted">
                  {used(c)} of {total(c)} slots used
                </span>
              }
            >
              {c.bags.length ? (
                c.bags.map((bag, i) => (
                  <div key={i} className="bag">
                    <h3>{bag.name}</h3>
                    <Slots slots={bag.slots} selected={itemId} onSelect={(item) => setItemId(item.id)} />
                  </div>
                ))
              ) : (
                <p className="muted">No bags to show. This needs a key with the inventories permission.</p>
              )}
            </Card>
            <ItemPanel itemId={itemId} onClose={() => setItemId(null)} />
          </div>
        </>
      )}
    </Loaded>
  );
}

const total = (c: CharacterDetail) => c.bags.reduce((sum, bag) => sum + bag.size, 0);
const used = (c: CharacterDetail) => c.bags.reduce((sum, bag) => sum + bag.slots.filter(Boolean).length, 0);

function Equipment({ tabs }: { tabs: CharacterDetail["equipment"] }) {
  const [tab, setTab] = useState(() => tabs.find((t) => t.active)?.tab ?? tabs[0]?.tab ?? 1);
  const shown = tabs.find((t) => t.tab === tab);
  return (
    <Card
      title="Equipment"
      aside={
        tabs.length > 1 && (
          <Pills
            label="Equipment template"
            value={tab}
            onChange={setTab}
            options={tabs.map((t) => [t.tab, t.name || `Template ${t.tab}`])}
          />
        )
      }
    >
      {shown?.items.length ? (
        <ul className="gear">
          {shown.items.map((item, i) => (
            <li key={i}>
              <div className="gear-item" tabIndex={0} {...hoverCard(() => <GearCard item={item} />, { tap: true })}>
                <ItemIcon item={item} size={40} />
                <div>
                  <small>{item.slot}</small>
                  <strong className={rarityClass(item.rarity)}>{gearName(item)}</strong>
                  {item.upgrades.length > 0 && (
                    <small>
                      {item.upgrades.map((u) => (u.count > 1 ? `${u.name} ×${u.count}` : u.name)).join(", ")}
                    </small>
                  )}
                </div>
              </div>
              <WikiLink title={item.name} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing equipped here.</p>
      )}
    </Card>
  );
}

function Builds({ builds }: { builds: CharacterDetail["builds"] }) {
  const [tab, setTab] = useState(() => builds.find((b) => b.active)?.tab ?? builds[0]?.tab ?? 1);
  const build = builds.find((b) => b.tab === tab);
  if (!build)
    return (
      <Card title="Build">
        <p className="muted">No build to show. This needs a key with the builds permission.</p>
      </Card>
    );
  return (
    <Card
      title="Build"
      aside={
        builds.length > 1 && (
          <Pills
            label="Build template"
            value={tab}
            onChange={setTab}
            options={builds.map((b) => [b.tab, b.name || `Build ${b.tab}`])}
          />
        )
      }
    >
      <div className="abilities">
        {build.skills.map((skill, i) => (
          <AbilityIcon key={i} ability={skill} size={44} />
        ))}
      </div>
      <ul className="specializations">
        {build.specializations.map((spec) => (
          <li key={spec.name}>
            <Icon src={spec.icon} name={spec.name} size={40} />
            <strong>{spec.name}</strong>
            <div className="abilities">
              {spec.traits.map((trait, i) => (
                <AbilityIcon key={i} ability={trait} size={32} />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
