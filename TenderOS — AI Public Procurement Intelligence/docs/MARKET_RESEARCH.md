# Market Research

Status: **desk research only. No customer interviews have been conducted yet.** Every quantitative market claim below is either sourced or explicitly marked as a hypothesis. Nothing here should be quoted externally until it is validated.

## Verified facts
| # | Fact | Source |
|---|------|--------|
| F1 | Greek public procurement is governed by Law 4412/2016 (transposes Directives 2014/24/EU, 2014/25/EU). | Greek Official Gazette ΦΕΚ Α' 147/08.08.2016 |
| F2 | ΕΣΗΔΗΣ is the national e-procurement system where electronic tenders are conducted and offers are submitted. | portal.eprocurement.gov.gr |
| F3 | ΚΗΜΔΗΣ is the central electronic registry of public contracts. Its operating rules were amended by joint ministerial decisions in 2026 (e.g. 4968/22.01.2026 and 87338/2026). | taxheaven.gr and forin.gr summaries of the decisions |
| F4 | Διαύγεια publishes administrative decisions of public bodies, including award decisions. An open-data feed is available without login (per third-party integrations; the official API documentation should be confirmed). | diavgeia.gov.gr; third-party scraper docs |
| F5 | TED offers an official Search API (POST /v3/notices/search) with anonymous read access. Limits: 250 notices per page, 15,000 per query. | docs.ted.europa.eu/api |
| F6 | Diavgis aggregates Greek procurement data from three official sources, including ΚΗΜΔΗΣ, into an OCDS feed (CC BY 4.0). | data.open-contracting.org/en/publication/161 |
| F7 | Only notices above EU thresholds must be published on TED. Most low-value Greek tenders appear only in national systems. | Directive 2014/24/EU art. 4 and 49–51 |

## Hypotheses to validate
| # | Hypothesis | How to validate |
|---|-----------|-----------------|
| H1 | A meaningful number of Greek SMEs bid regularly on public tenders (target segment: 10+ bids/year). | ΚΗΜΔΗΣ/Diavgis award data: count distinct winning ΑΦΜ by sector and frequency. |
| H2 | SMEs spend 20–80 person-hours per bid, mostly on reading documents and gathering certificates. | 15 discovery interviews + time logs from 5 design partners (TenderOS logs time per bid). |
| H3 | Disqualification for missing or expired documents is common and costly. | Interviews; sample of published exclusion decisions on Διαύγεια. |
| H4 | Willingness to pay is €50–€300/month per company, depending on bid volume. | Van Westendorp survey during the pilot; pricing is configurable in-product (PLANS_CONFIG_JSON). |
| H5 | Procurement consultants (who prepare bids for SMEs) are a secondary buyer segment. | Interviews with 5 consultancies. |

## Assumptions used in design
- **A1** Users work in Greek documents and an English or Greek UI. The extraction engine handles both.
- **A2** Users will upload tender documents they downloaded from ΕΣΗΔΗΣ. No automated scraping of authenticated portals.
- **A3** Data residency in the EU is expected by customers (Supabase EU region; PostHog EU host).

## Research backlog
1. Confirm the Διαύγεια OpenData API contract (endpoints, JSON format, rate limits) from the official documentation.
2. Determine whether ΚΗΜΔΗΣ offers a documented open-data API, and its reuse terms.
3. Licence review of the Diavgis OCDS feed for commercial use (CC BY 4.0 requires attribution).
4. Size the segment (H1) from award data.
