import { useMutation, useQuery } from "@tanstack/react-query";
import type { PriceWatch } from "@shared/types";
import { api, queryClient } from "./api";

type Side = PriceWatch["side"];
const WATCHES = ["watches"];

export const useWatches = () =>
  useQuery({
    queryKey: WATCHES,
    queryFn: () => api<{ watches: PriceWatch[] }>("/trading-post/watches").then((r) => r.watches),
    refetchInterval: 5 * 60_000,
  });

export const reloadWatches = () => queryClient.invalidateQueries({ queryKey: WATCHES });
export const saveWatch = (watch: { itemId: number; side: Side; price: number }) =>
  api("/trading-post/watches", "PUT", watch);
export const useRemoveWatch = () =>
  useMutation({ mutationFn: (id: string) => api(`/trading-post/watches/${id}`, "DELETE"), onSuccess: reloadWatches });

export const waitingFor = (side: Side) => (side === "buy" ? "Until it's listed for " : "Until someone offers ");
