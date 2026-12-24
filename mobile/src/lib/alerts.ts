import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import type { Announcement } from "@shared/types";
import { SelectedAccount, api, queryClient } from "./api";
import { getPrefs, setPrefs, usePrefs } from "./prefs";

export interface SentAlert {
  id: string;
  topic: "events" | "announcements" | "news" | "trades" | "prices" | "daily" | "weekly" | "birthdays";
  title: string;
  body: string;
  url: string;
  waypoint: string | null;
  sentAt: string;
  readAt: string | null;
}

export function useSentAlerts() {
  const signedIn = Boolean(useContext(SelectedAccount));
  return useQuery({
    queryKey: ["alerts"],
    queryFn: () => api<{ alerts: SentAlert[]; unread: number }>("/alerts/sent"),
    enabled: signedIn,
    refetchInterval: 5 * 60_000,
  });
}

export async function markRead() {
  await api("/alerts/sent/read", "POST");
  await queryClient.invalidateQueries({ queryKey: ["alerts"] });
}

/** News from whoever runs Mistlog, without the ones that were closed on this phone. */
export function useAnnouncements() {
  const { dismissed } = usePrefs();
  const { data } = useQuery({
    queryKey: ["announcements"],
    queryFn: () => api<{ announcements: Announcement[] }>("/announcements"),
    refetchInterval: 60_000,
    retry: false,
  });
  return data?.announcements.filter(({ id }) => !dismissed.includes(id)) ?? [];
}

export function dismiss(id: string, signedIn: boolean) {
  setPrefs({ dismissed: [...getPrefs().dismissed.slice(-50), id] });
  // Closes it on the website too.
  if (signedIn) void api(`/announcements/${id}/dismiss`, "POST").catch(() => {});
}
