import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Banner } from "../components/announcements";
import { Card, Loaded, Notice, Pills } from "../components/ui";
import { api, queryClient } from "../lib/api";
import { dateTime, number } from "../lib/format";
import type { Announcement, PastAnnouncement } from "../lib/types";

const HOUR = 3_600_000;
const LASTS: [number, string][] = [
  [HOUR, "1 hour"],
  [6 * HOUR, "6 hours"],
  [24 * HOUR, "1 day"],
  [72 * HOUR, "3 days"],
  [168 * HOUR, "1 week"],
  [0, "Until I end it"],
];
const EXAMPLES = { info: "New: track your raid wings", maintenance: "Mistlog is going down for maintenance" };

const refresh = () =>
  Promise.all(["admin", "announcements"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));

export function AnnouncementsTab() {
  const query = useQuery({
    queryKey: ["admin", "announcements"],
    queryFn: () => api<{ announcements: PastAnnouncement[]; devices: number }>("/admin/announcements"),
    staleTime: 0,
  });
  return (
    <Loaded query={query}>
      {({ announcements, devices }) => (
        <>
          <Compose devices={devices} />
          <Card title="Posted announcements">
            {announcements.length ? (
              <ul className="log">
                {announcements.map((announcement) => (
                  <Posted key={announcement.id} announcement={announcement} />
                ))}
              </ul>
            ) : (
              <p className="muted">Nothing posted yet.</p>
            )}
          </Card>
        </>
      )}
    </Loaded>
  );
}

const EMPTY = {
  kind: "maintenance" as Announcement["kind"],
  title: "",
  body: "",
  at: "",
  lasts: 24 * HOUR,
  push: false,
};

function Compose({ devices }: { devices: number }) {
  const [draft, setDraft] = useState(EMPTY);
  const [asking, setAsking] = useState(false);
  const change = (next: Partial<typeof EMPTY>) => {
    setAsking(false);
    setDraft({ ...draft, ...next });
  };
  const { kind, title, body, at, lasts, push } = draft;
  // The field holds the admin's local time, which is how Date reads it.
  const happensAt = kind === "maintenance" && at ? new Date(at).toISOString() : null;
  const post = useMutation({
    mutationFn: () =>
      api("/admin/announcements", "POST", {
        kind,
        title,
        body,
        happensAt,
        // Counted from the start of the maintenance, so the message doesn't vanish before it.
        endsAt: lasts ? new Date((happensAt ? Date.parse(happensAt) : Date.now()) + lasts).toISOString() : null,
        push,
      }),
    onSuccess: () => {
      setDraft(EMPTY);
      return refresh();
    },
    onSettled: () => setAsking(false),
  });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (asking) post.mutate();
    else setAsking(true);
  };
  return (
    <Card title="Post an announcement">
      <form className="form announce" onSubmit={onSubmit}>
        <Pills
          label="Kind"
          value={kind}
          onChange={(next) => change({ kind: next })}
          options={[
            ["maintenance", "Maintenance"],
            ["info", "News"],
          ]}
        />
        <label>
          Title
          <input
            value={title}
            onChange={(e) => change({ title: e.target.value })}
            required
            maxLength={80}
            placeholder={EXAMPLES[kind]}
          />
        </label>
        <label>
          Message (optional)
          <textarea value={body} onChange={(e) => change({ body: e.target.value })} maxLength={500} />
        </label>
        <div className="when">
          {kind === "maintenance" && (
            <label>
              Starts at (optional, your time)
              <input type="datetime-local" value={at} onChange={(e) => change({ at: e.target.value })} />
            </label>
          )}
          <label>
            {happensAt ? "Keep showing after it starts for" : "Show for"}
            <select value={lasts} onChange={(e) => change({ lasts: Number(e.target.value) })}>
              {LASTS.map(([ms, label]) => (
                <option key={ms} value={ms}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={push} onChange={(e) => change({ push: e.target.checked })} />
          Also send it as an alert to {number(devices)} {devices === 1 ? "device" : "devices"} with news alerts on
        </label>
        {title.trim() && <Banner announcement={{ kind, title, body, happensAt }} />}
        {post.isError && <Notice tone="error">{post.error.message}</Notice>}
        {post.isSuccess && !title && <Notice>Posted. Open pages show it within a minute.</Notice>}
        {asking && (
          <p>
            Everyone on the website and the app will see this
            {push ? ", and alerts can't be taken back once they're sent" : ""}.
          </p>
        )}
        <div className="form-foot">
          <button className="button primary" disabled={post.isPending}>
            {asking ? "Yes, post it" : "Post"}
          </button>
          {asking && (
            <button type="button" className="link" onClick={() => setAsking(false)}>
              Cancel
            </button>
          )}
        </div>
      </form>
    </Card>
  );
}

function Posted({ announcement: a }: { announcement: PastAnnouncement }) {
  const end = useMutation({ mutationFn: () => api(`/admin/announcements/${a.id}/end`, "POST"), onSuccess: refresh });
  const facts = [
    `${a.adminName}, ${dateTime(a.createdAt)}`,
    a.happensAt && `starts ${dateTime(a.happensAt)}`,
    a.endsAt ? `${a.running ? "shows until" : "ended"} ${dateTime(a.endsAt)}` : "shows until you end it",
    a.alertedDevices !== null && `alert sent to ${number(a.alertedDevices)}`,
    `closed by ${number(a.dismissed)}`,
  ];
  return (
    <li>
      <span>
        <strong>{a.title}</strong>{" "}
        <span className={a.running ? "tag bad" : "tag"}>{a.running ? "Showing" : "Ended"}</span>
        {a.body && <p>{a.body}</p>}
        <small>{facts.filter(Boolean).join(" · ")}</small>
        {end.isError && <Notice tone="error">{end.error.message}</Notice>}
      </span>
      {a.running && (
        <button className="button small" disabled={end.isPending} onClick={() => end.mutate()}>
          End now
        </button>
      )}
    </li>
  );
}
