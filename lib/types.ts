export type TierKey = "S" | "A" | "B" | "C" | "Z" | "unranked";

export type TierMap = Record<TierKey, string[]>;

export type Tierlist = {
  id: string;
  title: string;
  authors: string[];
  tiers: TierMap;
  created_at?: string;
  updated_at?: string;
};
