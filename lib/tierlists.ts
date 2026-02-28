import { supabase } from "@/lib/supabase";
import type { TierKey, Tierlist, TierMap } from "@/lib/types";

export const tierKeys: TierKey[] = ["S", "A", "B", "C", "Z", "unranked"];

export const emptyTiers = (memberIds: string[]): TierMap => ({
  S: [],
  A: [],
  B: [],
  C: [],
  Z: [],
  unranked: [...memberIds],
});

export const normalizeTierMap = (tiers: Partial<TierMap> | null | undefined) => {
  const safe = tiers ?? {};
  const normalized = tierKeys.reduce<TierMap>((acc, key) => {
    const value = safe[key];
    acc[key] = Array.isArray(value) ? value : [];
    return acc;
  }, {} as TierMap);
  return normalized;
};

export const normalizeTierlist = (tierlist: Tierlist): Tierlist => {
  return {
    ...tierlist,
    authors: Array.isArray(tierlist.authors) ? tierlist.authors : [],
    tiers: normalizeTierMap(tierlist.tiers),
  };
};

export const getTierlists = async () => {
  return supabase
    .from("tierlists")
    .select("id, title, authors, tiers, created_at, updated_at")
    .order("updated_at", { ascending: false });
};

export const getTierlistById = async (id: string) => {
  return supabase
    .from("tierlists")
    .select("id, title, authors, tiers, created_at, updated_at")
    .eq("id", id)
    .single();
};

export const createTierlist = async (payload: {
  title: string;
  authors: string[];
  tiers: TierMap;
}) => {
  return supabase
    .from("tierlists")
    .insert(payload)
    .select("id, title, authors, tiers, created_at, updated_at")
    .single();
};

export const updateTierlist = async (id: string, payload: Partial<Tierlist>) => {
  return supabase
    .from("tierlists")
    .update(payload)
    .eq("id", id)
    .select("id, title, authors, tiers, created_at, updated_at")
    .single();
};
