import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AchievementCard } from "../components/AchievementCard";
import { Card, Icon, Loaded, Notice, PageTitle, Pills } from "../components/ui";
import { usePlayerData } from "../lib/api";
import { number } from "../lib/format";
import type { Achievement, AchievementGroup } from "../lib/types";

type Filter = "all" | "open" | "done";
interface List {
  name?: string;
  description?: string;
  achievements: Achievement[];
}

export function Achievements() {
  const { view = "near" } = useParams();
  const query = usePlayerData<{ problem: string | null; points: number | null; groups: AchievementGroup[] }>(
    "/achievements",
  );
  return (
    <>
      <PageTitle note={query.data?.points != null && `${number(query.data.points)} achievement points`}>
        Achievements
      </PageTitle>
      <Loaded query={query}>
        {({ problem, groups }) => (
          <>
            {problem && <Notice>{problem}</Notice>}
            <div className="browse">
              <nav aria-label="Achievement categories">
                <Link to="/achievements/near" aria-current={view === "near" ? "page" : undefined}>
                  Almost there
                </Link>
                <Link to="/achievements/tracked" aria-current={view === "tracked" ? "page" : undefined}>
                  Tracked
                </Link>
                {groups.map((group) => (
                  <details key={group.id} open={group.categories.some((c) => String(c.id) === view) || undefined}>
                    <summary>{group.name}</summary>
                    {group.categories.map((c) => (
                      <Link
                        key={c.id}
                        to={`/achievements/${c.id}`}
                        aria-current={String(c.id) === view ? "page" : undefined}
                      >
                        <Icon src={c.icon} name={c.name} size={24} />
                        <span>{c.name}</span>
                        <small>
                          {c.done}/{c.total}
                        </small>
                      </Link>
                    ))}
                  </details>
                ))}
              </nav>
              <CategoryList key={view} view={view} />
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

const EMPTY: Record<string, string> = {
  near: "Nothing in progress right now. Pick a category to find something to start.",
  tracked: "You aren't tracking any achievements. Star one to keep it here.",
};

function CategoryList({ view }: { view: string }) {
  const special = view === "near" || view === "tracked";
  const query = usePlayerData<List>(
    special ? `/achievements/${view}` : `/achievements/categories/${encodeURIComponent(view)}`,
  );
  const [filter, setFilter] = useState<Filter>("all");
  return (
    <div className="stack">
      <Loaded query={query}>
        {({ name, description, achievements }) => {
          const shown = achievements.filter((a) => filter === "all" || (filter === "done") === (a.status === "done"));
          return (
            <>
              <div className="card-head">
                <div>
                  <h2>{name ?? (view === "near" ? "Almost there" : "Tracked")}</h2>
                  {description && <p className="muted">{description}</p>}
                </div>
                {view !== "near" && (
                  <Pills
                    label="Filter"
                    value={filter}
                    onChange={setFilter}
                    options={[
                      ["all", "All"],
                      ["open", "To do"],
                      ["done", "Done"],
                    ]}
                  />
                )}
              </div>
              {shown.length ? (
                <ul className="achievements">
                  {shown.map((a) => (
                    <AchievementCard key={a.id} achievement={a} />
                  ))}
                </ul>
              ) : (
                <Card>
                  <p className="muted">{(!achievements.length && EMPTY[view]) || "Nothing here."}</p>
                </Card>
              )}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}
