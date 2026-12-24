import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api, queryClient } from "../lib/api";
import { dateTime } from "../lib/format";
import type { Announcement } from "../lib/types";

const CLOSED_KEY = "mistlog.announcements";
const KEY = ["announcements"];
const readClosed = () => localStorage.getItem(CLOSED_KEY)?.split(",") ?? [];

export function Announcements({ signedIn }: { signedIn: boolean }) {
  const [closed, setClosed] = useState(readClosed);
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => api<{ announcements: Announcement[] }>("/announcements"),
    refetchInterval: 60_000,
  });
  const close = (id: string) => {
    const next = [...readClosed(), id].slice(-20);
    localStorage.setItem(CLOSED_KEY, next.join());
    setClosed(next);
    // For players it's saved on the server too, so it stays closed on their other devices.
    if (signedIn)
      void api(`/announcements/${id}/dismiss`, "POST")
        .then(() => queryClient.invalidateQueries({ queryKey: KEY }))
        .catch(() => {});
  };
  const showing = query.data?.announcements.filter((a) => !closed.includes(a.id)) ?? [];
  return (
    <div className="announcements" role="region" aria-label="Announcements" aria-live="polite">
      {showing.map((announcement) => (
        <Banner key={announcement.id} announcement={announcement} onClose={() => close(announcement.id)} />
      ))}
    </div>
  );
}

export function Banner({
  announcement: { kind, title, body, happensAt },
  onClose,
}: {
  announcement: Pick<Announcement, "kind" | "title" | "body" | "happensAt">;
  onClose?: () => void;
}) {
  return (
    <div className={`announcement ${kind} ${onClose ? "" : "preview"}`}>
      <div>
        <strong>{title}</strong>
        {happensAt && <span> Starts {dateTime(happensAt)}, your time.</span>}
        {body && <p>{body}</p>}
      </div>
      {onClose && (
        <button onClick={onClose} aria-label={`Close: ${title}`}>
          Close
        </button>
      )}
    </div>
  );
}
