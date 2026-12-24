import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { clock, dateTime, number } from "@shared/format";
import type { Announcement, PastAnnouncement } from "@shared/types";
import { api, queryClient } from "@/lib/api";
import { colors } from "@/lib/theme";
import { Banner } from "../Announcements";
import { Text } from "../Text";
import { Button, Card, CheckBox, Field, Loaded, Muted, Notice, Pills, Select, Tag } from "../ui";
import { reloadAdmin, useAdmin } from "./shared";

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

const refresh = () => Promise.all([reloadAdmin(), queryClient.invalidateQueries({ queryKey: ["announcements"] })]);

export function Announce() {
  const query = useAdmin<{ announcements: PastAnnouncement[]; devices: number }>("/announcements");
  return (
    <Loaded query={query}>
      {({ announcements, devices }) => (
        <>
          <Compose devices={devices} />
          <Card title="Posted announcements">
            {announcements.length ? (
              <View>
                {announcements.map((announcement, i) => (
                  <Posted key={announcement.id} announcement={announcement} last={i === announcements.length - 1} />
                ))}
              </View>
            ) : (
              <Muted>Nothing posted yet.</Muted>
            )}
          </Card>
        </>
      )}
    </Loaded>
  );
}

const midnight = (daysAhead: number) => {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + daysAhead);
  return day;
};
const dayName = (ahead: number) =>
  ahead === 0
    ? "Today"
    : ahead === 1
      ? "Tomorrow"
      : midnight(ahead).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
const NO_TIME = -1;
/** Every quarter of an hour. Set as clock time, so days when the clocks change still come out right. */
const timeOf = (day: number, minutes: number) => {
  const time = midnight(day);
  time.setHours(Math.floor(minutes / 60), minutes % 60);
  return time;
};
const TIMES = Array.from({ length: 96 }, (_, i): [number, string] => [i * 15, clock(timeOf(1, i * 15).getTime())]);

const EMPTY = {
  kind: "maintenance" as Announcement["kind"],
  title: "",
  body: "",
  day: NO_TIME,
  minutes: 20 * 60,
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
  const { kind, title, body, day, minutes, lasts, push } = draft;
  const happensAt = kind === "maintenance" && day !== NO_TIME ? timeOf(day, minutes).toISOString() : null;
  const post = useMutation({
    mutationFn: () =>
      api("/admin/announcements", "POST", {
        kind,
        title: title.trim(),
        body: body.trim(),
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
  return (
    <Card title="Post an announcement" style={{ gap: 14 }}>
      <Pills
        even
        label="Kind"
        value={kind}
        onChange={(next) => change({ kind: next })}
        options={[
          ["maintenance", "Maintenance"],
          ["info", "News"],
        ]}
      />
      <Field
        label="Title"
        value={title}
        onChangeText={(next) => change({ title: next })}
        maxLength={80}
        placeholder={EXAMPLES[kind]}
      />
      <Field
        label="Message (optional)"
        value={body}
        onChangeText={(next) => change({ body: next })}
        maxLength={500}
        multiline
        style={{ minHeight: 90, paddingTop: 11, textAlignVertical: "top" }}
      />
      {kind === "maintenance" && (
        <View style={{ gap: 4 }}>
          <Text kind="strong">Starts (optional, your time)</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Select
              label="Day it starts"
              value={day}
              onChange={(next) => change({ day: next })}
              options={[
                [NO_TIME, "No time"],
                ...Array.from({ length: 14 }, (_, i): [number, string] => [i, dayName(i)]),
              ]}
              style={{ flex: 1.4 }}
            />
            {day !== NO_TIME && (
              <Select
                label="Time it starts"
                value={minutes}
                onChange={(next) => change({ minutes: next })}
                options={TIMES}
                style={{ flex: 1 }}
              />
            )}
          </View>
        </View>
      )}
      <View style={{ gap: 4 }}>
        <Text kind="strong">{happensAt ? "Keep showing after it starts for" : "Show for"}</Text>
        <Select label="Show for" value={lasts} onChange={(next) => change({ lasts: next })} options={LASTS} />
      </View>
      <CheckBox on={push} onChange={(next) => change({ push: next })}>
        {`Also send it as an alert to ${number(devices)} ${devices === 1 ? "device" : "devices"} with news alerts on`}
      </CheckBox>
      {!!title.trim() && <Banner announcement={{ kind, title, body, happensAt }} />}
      {post.isError && <Notice tone="error">{post.error.message}</Notice>}
      {post.isSuccess && !title && <Notice>Posted. Everyone sees it within a minute.</Notice>}
      {asking && (
        <Text>
          Everyone on the website and the app will see this
          {push ? ", and alerts can't be taken back once they're sent" : ""}.
        </Text>
      )}
      <View style={{ flexDirection: "row", gap: 8 }}>
        {asking && (
          <Button style={{ flex: 1 }} onPress={() => setAsking(false)}>
            Cancel
          </Button>
        )}
        <Button
          style={{ flex: 1 }}
          tone="primary"
          disabled={!title.trim() || post.isPending}
          onPress={() => (asking ? post.mutate() : setAsking(true))}
        >
          {asking ? "Yes, post it" : "Post"}
        </Button>
      </View>
    </Card>
  );
}

function Posted({ announcement: a, last }: { announcement: PastAnnouncement; last: boolean }) {
  const end = useMutation({ mutationFn: () => api(`/admin/announcements/${a.id}/end`, "POST"), onSuccess: refresh });
  const facts = [
    `${a.adminName}, ${dateTime(a.createdAt)}.`,
    a.happensAt && `Starts ${dateTime(a.happensAt)}.`,
    a.endsAt ? `${a.running ? "Shows until" : "Ended"} ${dateTime(a.endsAt)}.` : "Shows until you end it.",
    a.alertedDevices !== null &&
      `Alert sent to ${number(a.alertedDevices)} ${a.alertedDevices === 1 ? "device" : "devices"}.`,
    `Closed by ${number(a.dismissed)}.`,
  ];
  return (
    <View style={[{ paddingVertical: 11, gap: 4 }, !last && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text kind="strong" style={{ flexShrink: 1 }}>
          {a.title}
        </Text>
        <Tag bad={a.running}>{a.running ? "Showing" : "Ended"}</Tag>
      </View>
      {!!a.body && <Text>{a.body}</Text>}
      <Text kind="small">{facts.filter(Boolean).join(" ")}</Text>
      {end.isError && <Notice tone="error">{end.error.message}</Notice>}
      {a.running && (
        <Button disabled={end.isPending} onPress={() => end.mutate()} label={`End ${a.title} now`}>
          End now
        </Button>
      )}
    </View>
  );
}
