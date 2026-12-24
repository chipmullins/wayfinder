import type { Check, Weeklies } from "../lib/types";
import { Bar, WikiLink } from "./ui";

export const doneCount = (checks: Check[]) => checks.filter((check) => check.done).length;

/** Eight different paths earn a reward, and then the count starts over. */
export const Frequenter = ({ progress }: { progress: NonNullable<Weeklies["dungeons"]["frequenter"]> }) => (
  <div className="frequenter">
    <strong>Dungeon Frequenter</strong> <WikiLink title="Dungeon Frequenter" />
    <Bar value={progress.current} max={progress.max} label="Dungeon Frequenter" />
    <small>Finish eight different paths, on any days, for 5 gold and a Chest of Dungeoneering.</small>
  </div>
);
