import type { ContractType, SourceKey, Tender } from "@/lib/types";

export type NormalizedTender = Omit<Tender, "id" | "ingestedAt" | "ownerOrgId" | "isSample">;

export interface SourceInfo {
  key: SourceKey;
  name: string;
  nameLocal?: string;
  officialUrl: string;
  integration: "api" | "manual" | "sample";
  /** What we verified about access; shown verbatim in the Sources screen and docs. */
  accessNotes: string;
  dataUse: string;
  updateFrequency: string;
  status: "verified" | "documented_unverified" | "manual_only" | "sample";
}

export interface SourceAdapter extends SourceInfo {
  liveEnabled(): boolean;
  fetchLatest?(opts: { since: Date; limit: number }): Promise<NormalizedTender[]>;
}

export function inferContractType(s: string): ContractType {
  const n = s.toLowerCase();
  if (/work|εργ(?:ο|ασ)|κατασκευ|45\d{6}/.test(n)) return "works";
  if (/suppl|προμηθ|supply/.test(n)) return "supplies";
  return "services";
}
