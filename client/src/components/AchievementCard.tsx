import { api, queryClient } from "../lib/api";
import type { Achievement } from "../lib/types";
import { StarButton } from "./events";
import { Bar, Icon, WikiLink } from "./ui";

const STATUS = { done: "Done", progress: "In progress", todo: "Not started", locked: "Locked" };

async function toggle(achievement: Achievement) {
  await api(`/achievements/${achievement.id}/tracked`, "PUT", { tracked: !achievement.tracked }).catch(() => {});
  await queryClient.invalidateQueries({ queryKey: ["player"] });
}

export function AchievementCard({ achievement: a }: { achievement: Achievement }) {
  const left = a.steps.filter((step) => !step.done).length;
  return (
    <li className={`card achievement ${a.status}`}>
      <Icon src={a.icon} name={a.name} size={44} />
      <div>
        <div className="achievement-head">
          <h3>{a.name}</h3>
          <span className="tag">{STATUS[a.status]}</span>
          <span className="points">
            {a.earned}/{a.points} AP
          </span>
        </div>
        {(a.requirement || a.description) && <p>{a.requirement || a.description}</p>}
        {a.status !== "locked" && a.max > 1 && (
          <Bar value={a.current} max={a.max} label={a.name} tone={a.status === "done" ? "green" : ""} />
        )}
        {a.steps.length > 0 && (
          <details>
            <summary>{left ? `${left} ${left === 1 ? "step" : "steps"} left` : "All steps done"}</summary>
            <ul className="steps">
              {a.steps.map((step, i) => (
                <li key={i} className={step.done ? "done" : ""}>
                  {step.text}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="achievement-actions">
        <StarButton on={a.tracked} name={a.name} onToggle={() => void toggle(a)} />
        <WikiLink title={a.name} />
      </div>
    </li>
  );
}
