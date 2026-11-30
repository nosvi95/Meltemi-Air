import type { SourceKey } from "@/lib/types";
import { tedAdapter } from "./ted";
import type { SourceAdapter } from "./types";

const diavgeia: SourceAdapter = {
  key: "diavgeia",
  name: "Διαύγεια (Diavgeia)",
  nameLocal: "Πρόγραμμα Διαύγεια",
  officialUrl: "https://diavgeia.gov.gr",
  integration: "api",
  accessNotes: "Public open-data API (no key) publishing administrative decisions, including award decisions and tender summaries. Useful for award history and competition indicators rather than as the primary discovery feed. Endpoint parameters and JSON format must be verified against the official OpenData documentation before enabling.",
  dataUse: "Public sector information published under the Διαύγεια transparency programme (Law 3861/2010).",
  updateFrequency: "Continuous; poll daily.",
  status: "documented_unverified",
  liveEnabled: () => false, // Not enabled until the API contract has been verified live.
};

const khmdhs: SourceAdapter = {
  key: "khmdhs",
  name: "ΚΗΜΔΗΣ — Central Electronic Registry of Public Contracts",
  nameLocal: "Κεντρικό Ηλεκτρονικό Μητρώο Δημοσίων Συμβάσεων",
  officialUrl: "https://www.eprocurement.gov.gr",
  integration: "manual",
  accessNotes: "We could not confirm a documented public API during research. Supported via manual import: enter the ΑΔΑΜ reference and upload the notice documents. Third-party OCDS feeds aggregating ΚΗΜΔΗΣ data exist (e.g. via the Open Contracting Data Registry) and can be added as a separate adapter after licence review.",
  dataUse: "Notices are public; reuse terms of any automated access must be confirmed with the Ministry before integration.",
  updateFrequency: "Manual",
  status: "manual_only",
  liveEnabled: () => false,
};

const esidis: SourceAdapter = {
  key: "esidis",
  name: "ΕΣΗΔΗΣ — National Electronic Public Procurement System",
  nameLocal: "Εθνικό Σύστημα Ηλεκτρονικών Δημοσίων Συμβάσεων",
  officialUrl: "https://portal.eprocurement.gov.gr",
  integration: "manual",
  accessNotes: "Tender documents are published on the ΕΣΗΔΗΣ portal; no public API is offered. Users import a tender by its system number and upload the documents they downloaded. TenderOS never automates submission to ΕΣΗΔΗΣ.",
  dataUse: "Documents uploaded by a user remain private to that organisation.",
  updateFrequency: "Manual",
  status: "manual_only",
  liveEnabled: () => false,
};

const manual: SourceAdapter = {
  key: "manual",
  name: "Manual import",
  officialUrl: "",
  integration: "manual",
  accessNotes: "Any tender a user enters by hand. Private to the importing organisation.",
  dataUse: "Organisation-private.",
  updateFrequency: "Manual",
  status: "verified",
  liveEnabled: () => false,
};

const sample: SourceAdapter = {
  key: "demo_sample",
  name: "Sample data (not real tenders)",
  officialUrl: "",
  integration: "sample",
  accessNotes: "Illustrative records created for demonstration. They do not correspond to real procurement opportunities and are badged SAMPLE everywhere in the product.",
  dataUse: "Demo only.",
  updateFrequency: "—",
  status: "sample",
  liveEnabled: () => false,
};

export const SOURCES: SourceAdapter[] = [tedAdapter, diavgeia, khmdhs, esidis, manual, sample];

export function getSource(key: SourceKey): SourceAdapter {
  return SOURCES.find((s) => s.key === key)!;
}
