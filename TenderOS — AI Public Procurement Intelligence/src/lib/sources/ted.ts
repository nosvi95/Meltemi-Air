import type { NormalizedTender, SourceAdapter } from "./types";
import { inferContractType } from "./types";

/**
 * TED (Tenders Electronic Daily) Search API v3.
 * Documented at https://docs.ted.europa.eu/api/ — POST /v3/notices/search with
 * { query, fields, page, limit, paginationMode } in the JSON body. Read access is
 * anonymous. Limits (per docs): 250 notices/page, 15k retrievable per query.
 *
 * Field names follow the TED expert-search field list. They could not be exercised
 * from the development environment (network-restricted), so the mapping is defensive
 * and must be validated on the first live run (see docs/SYSTEM_ARCHITECTURE.md).
 */
const ENDPOINT = "https://api.ted.europa.eu/v3/notices/search";
const FIELDS = [
  "publication-number", "notice-title", "buyer-name", "publication-date",
  "classification-cpv", "place-of-performance", "deadline-receipt-tender-date-lot",
  "contract-nature", "estimated-value-lot", "estimated-value-cur-lot", "description-proc",
];

type TedNotice = Record<string, unknown>;

function first(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (Array.isArray(v)) return first(v[0]);
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    return first(o.ell ?? o.ELL ?? o.eng ?? o.ENG ?? Object.values(o)[0]);
  }
  return String(v);
}

function arr(v: unknown): string[] {
  if (v == null) return [];
  return (Array.isArray(v) ? v : [v]).map(String);
}

export function mapTedNotice(n: TedNotice): NormalizedTender | null {
  const pub = first(n["publication-number"]);
  const title = first(n["notice-title"]);
  if (!pub || !title) return null;
  const cpv = arr(n["classification-cpv"]).map((c) => (/^\d{8}$/.test(c) ? `${c}` : c));
  const value = Number(first(n["estimated-value-lot"]));
  const nature = first(n["contract-nature"]) ?? "";
  return {
    sourceKey: "ted",
    externalId: pub,
    sourceUrl: `https://ted.europa.eu/en/notice/-/detail/${pub}`,
    title,
    description: first(n["description-proc"]) ?? "",
    authority: first(n["buyer-name"]) ?? "Unknown authority",
    country: "GR",
    region: undefined,
    cpvCodes: cpv,
    estimatedValue: Number.isFinite(value) && value > 0 ? value : undefined,
    currency: first(n["estimated-value-cur-lot"]) ?? "EUR",
    procedureType: undefined,
    contractType: inferContractType(`${nature} ${cpv[0] ?? ""}`),
    publishedAt: new Date(first(n["publication-date"]) ?? Date.now()).toISOString(),
    deadlineAt: first(n["deadline-receipt-tender-date-lot"]) ? new Date(first(n["deadline-receipt-tender-date-lot"])!).toISOString() : undefined,
    status: "open",
    language: "el",
  };
}

export const tedAdapter: SourceAdapter = {
  key: "ted",
  name: "TED — Tenders Electronic Daily",
  officialUrl: "https://ted.europa.eu",
  integration: "api",
  accessNotes: "Official EU Search API v3 (POST /v3/notices/search). Anonymous read access; max 250 notices per page and 15,000 per query. Covers above-EU-threshold notices only — most small Greek tenders are not on TED.",
  dataUse: "TED notices are published by the EU Publications Office and are reusable under the Commission's reuse policy (attribution required).",
  updateFrequency: "Published Monday–Friday; poll once per working day.",
  status: "documented_unverified",
  liveEnabled: () => process.env.TED_LIVE_ENABLED === "true",
  async fetchLatest({ since, limit }) {
    const ymd = since.toISOString().slice(0, 10).replace(/-/g, "");
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        query: `place-of-performance IN (GRC) AND publication-date>=${ymd}`,
        fields: FIELDS,
        page: 1,
        limit: Math.min(limit, 250),
        paginationMode: "PAGE_NUMBER",
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`TED API responded ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const json = (await res.json()) as { notices?: TedNotice[] };
    return (json.notices ?? []).map(mapTedNotice).filter((x): x is NormalizedTender => x !== null);
  },
};
