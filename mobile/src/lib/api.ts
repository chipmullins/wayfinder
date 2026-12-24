import { QueryClient, focusManager, useMutation, useQuery } from "@tanstack/react-query";
import Constants from "expo-constants";
import * as SecureStore from "expo-secure-store";
import { createContext, useContext } from "react";
import { AppState, Platform } from "react-native";
import type { Account, EventSchedule, User } from "@shared/types";

/** Set when the app is built. While developing, the server runs on the same computer as Expo. */
function findServer(): string {
  const address = process.env.EXPO_PUBLIC_API_URL;
  if (address) return address.replace(/\/+$/, "");
  const computer = Constants.expoConfig?.hostUri?.split(":")[0];
  return `http://${computer ?? "localhost"}:4000`;
}
export const SERVER = findServer();

/** Icons and map tiles come as paths on the server. */
export const asset = (path: string) => (path.startsWith("/") ? SERVER + path : path);

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const TOKEN = "mistlog.session";
let token: string | null = null;
export async function loadToken() {
  token = await SecureStore.getItemAsync(TOKEN).catch(() => null);
}
async function saveToken(next: string | null) {
  token = next;
  if (next) await SecureStore.setItemAsync(TOKEN, next, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  else await SecureStore.deleteItemAsync(TOKEN);
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const sentToken = token;
  let res: Response;
  try {
    res = await fetch(`${SERVER}/api${path}`, {
      method,
      // Signing in uses a token, so any cookies stay out of it.
      credentials: "omit",
      headers: {
        "X-Mistlog-App": Platform.OS,
        ...(sentToken ? { Authorization: `Bearer ${sentToken}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach Mistlog. Check your connection and try again.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // The session ran out, so go back to the sign-in screen.
    if (res.status === 401 && !path.startsWith("/auth") && sentToken === token) void endSession();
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
AppState.addEventListener("change", (state) => focusManager.setFocused(state === "active"));

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: () => api<{ user: User | null }>("/auth/me"), staleTime: Infinity });

function setMe(user: User | null) {
  queryClient.setQueryData(["me"], { user });
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
}

export async function startSession(path: "/auth/signin" | "/auth/signup", form: object) {
  const { user, token } = await api<{ user: User; token: string }>(path, "POST", form);
  await saveToken(token);
  setMe(user);
}

export async function endSession() {
  await saveToken(null).catch(() => {});
  setMe(null);
}

export const useSignOut = () =>
  useMutation({ mutationFn: () => api("/auth/signout", "POST"), onSuccess: () => endSession() });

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
}
export const SelectedAccount = createContext<Selected | null>(null);
export function useSelected(): Selected {
  const value = useContext(SelectedAccount);
  if (!value) throw new Error("No account selected");
  return value;
}

const playerQuery = <T>(account: Account | undefined, path: string) => ({
  queryKey: ["player", account?.id, account?.lastSyncedAt, path],
  queryFn: () => api<T>(`/accounts/${account!.id}${path}`),
});

/** Player data for the selected account. A finished sync changes the key, which loads the new data. */
export function usePlayerData<T>(path: string) {
  const { account } = useSelected();
  return useQuery({
    ...playerQuery<T>(account, path),
    placeholderData: (previous, query) =>
      query?.queryKey[1] === account.id && query.queryKey[3] === path ? previous : undefined,
  });
}

/** The same for screens that also work signed out, where there's nothing to load. */
export function useOptionalPlayerData<T>(path: string) {
  const account = useContext(SelectedAccount)?.account;
  return useQuery({ ...playerQuery<T>(account, path), enabled: Boolean(account) });
}

export const reloadPlayer = () => queryClient.invalidateQueries({ queryKey: ["player"] });

export async function syncNow(accountId: string) {
  try {
    await api(`/accounts/${accountId}/sync`, "POST");
  } finally {
    await queryClient.invalidateQueries({ queryKey: ["accounts"] });
  }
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
