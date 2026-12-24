import { db } from "../lib/db.js";

const DAY = 86_400_000;
const KEEP = 400 * DAY;

/** Page views are kept for a bit over a year, which is what the longest chart needs. */
export function startUsageCleanup(): () => void {
  const clean = () =>
    db.pageView
      .deleteMany({ where: { at: { lt: new Date(Date.now() - KEEP) } } })
      .catch((err: Error) => console.error("Usage cleanup:", err.message));
  const timer = setInterval(clean, DAY);
  void clean();
  return () => clearInterval(timer);
}
