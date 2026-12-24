import { useState } from "react";
import { Analytics } from "@/components/admin/Analytics";
import { Announce } from "@/components/admin/Announce";
import { Activity, Overview } from "@/components/admin/Overview";
import { reloadAdmin } from "@/components/admin/shared";
import { Users } from "@/components/admin/Users";
import { Screen } from "@/components/Screen";
import { Card, Pills } from "@/components/ui";

const TABS = {
  overview: ["Overview", Overview],
  analytics: ["Analytics", Analytics],
  announcements: ["Announcements", Announce],
  users: ["Users", Users],
  activity: ["Activity", Activity],
} as const;
type Tab = keyof typeof TABS;

export default function Admin() {
  const [tab, setTab] = useState<Tab>("overview");
  const [, Content] = TABS[tab];
  return (
    <Screen title="Admin" refresh={reloadAdmin}>
      <Card tight>
        <Pills
          label="Admin"
          value={tab}
          onChange={setTab}
          options={(Object.keys(TABS) as Tab[]).map((key) => [key, TABS[key][0]])}
        />
      </Card>
      <Content />
    </Screen>
  );
}
