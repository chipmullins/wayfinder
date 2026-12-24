import { QueryClient, keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { Account, EventSchedule, User } from "./types";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach Mistlog. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // The session ran out, so go back to the sign-in page.
    if (res.status === 401 && !path.startsWith("/auth")) setMe(null);
    throw new ApiError(res.status, data?.error ?? "Something went wrong. Try again.");
  }
  return data as T;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status >= 400 && err.status < 500),
    },
  },
});

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: () => api<{ user: User | null }>("/auth/me"), staleTime: Infinity });

export function setMe(user: User | null) {
  queryClient.setQueryData(["me"], { user });
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
}

export const useSignOut = () =>
  useMutation({ mutationFn: () => api("/auth/signout", "POST"), onSuccess: () => setMe(null) });

/** Polling also tells the server someone is here, which keeps their data syncing. */
export const useAccounts = (enabled: boolean) =>
  useQuery({
    queryKey: ["accounts"],
    queryFn: () => api<{ accounts: Account[] }>("/accounts").then((r) => r.accounts),
    enabled,
    refetchInterval: 60_000,
  });

interface Selected {
  user: User;
  account: Account;
  accounts: Account[];
  select(id: string): void;
}
export const SelectedAccount = createContext<Selected | null>(null);
export function useSelected(): Selected {
  const value = useContext(SelectedAccount);
  if (!value) throw new Error("No account selected");
  return value;
}

/** Player data for the selected account. A finished sync changes the key, which loads the new data. */
export function usePlayerData<T>(path: string) {
  const { account } = useSelected();
  return useQuery({
    queryKey: ["player", account.id, account.lastSyncedAt, path],
    queryFn: () => api<T>(`/accounts/${account.id}${path}`),
    placeholderData: (previous, query) =>
      query?.queryKey[1] === account.id && query.queryKey[3] === path ? keepPreviousData(previous) : undefined,
  });
}

let clockOffset = 0;
export const serverNow = () => Date.now() + clockOffset;

export const useEvents = () =>
  useQuery({
    queryKey: ["events"],
    queryFn: async () => {
      const asked = Date.now();
      const schedule = await api<EventSchedule>("/events");
      clockOffset = schedule.serverTime - (asked + Date.now()) / 2;
      return schedule;
    },
    staleTime: 15 * 60_000,
    refetchInterval: 30 * 60_000,
  });

export async function trackEvent(eventId: string, tracked: boolean) {
  const set = (on: boolean) =>
    queryClient.setQueryData<EventSchedule>(
      ["events"],
      (old) =>
        old && {
          ...old,
          tracked: on ? [...new Set([...old.tracked, eventId])] : old.tracked.filter((id) => id !== eventId),
        },
    );
  set(tracked);
  try {
    await api(`/events/${eventId}/tracked`, "PUT", { tracked });
  } catch (err) {
    set(!tracked);
    throw err;
  }
}
