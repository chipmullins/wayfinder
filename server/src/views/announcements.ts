import type { Announcement } from "../generated/prisma/client.js";
import { db } from "../lib/db.js";

const running = () => ({ OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] });

const view = ({ id, kind, title, body, happensAt, createdAt, endsAt }: Announcement) => ({
  id,
  kind,
  title,
  body,
  happensAt,
  createdAt,
  endsAt,
});

/** What to show right now, without the ones this player already closed. */
export async function currentAnnouncements(userId?: string) {
  const rows = await db.announcement.findMany({
    where: { ...running(), ...(userId && { dismissals: { none: { userId } } }) },
    orderBy: { createdAt: "desc" },
    take: 5,
  });
  return rows.map(view);
}

export async function announcementHistory() {
  const rows = await db.announcement.findMany({
    include: { _count: { select: { dismissals: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return rows.map((row) => ({
    ...view(row),
    adminName: row.adminName,
    alertedDevices: row.alertedDevices,
    dismissed: row._count.dismissals,
    running: !row.endsAt || row.endsAt > new Date(),
  }));
}
