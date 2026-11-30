import type { RequirementCategory } from "@/lib/types";

/**
 * Gold-labelled evaluation set for the SAMPLE tender document (sample-document.ts).
 * Labelled by hand. Each expected item is matched by (category, page, key phrase).
 * Extend with real (anonymised) tender documents as they become available —
 * see docs/AI_EVALUATION.md for the labelling protocol.
 */
export interface GoldRequirement {
  id: string;
  category: RequirementCategory | RequirementCategory[];
  page: number;
  phrase: string; // normalised substring that must appear in the extracted excerpt/text
  threshold?: { kind: string; value: number };
}

export const GOLD_REQUIREMENTS: GoldRequirement[] = [
  { id: "deadline-1", category: "deadline", page: 1, phrase: "15/01/2027" },
  { id: "tax-ss", category: "eligibility", page: 2, phrase: "φορολογικη ενημεροτητα" },
  { id: "criminal", category: "eligibility", page: 2, phrase: "ποινικου μητρωου" },
  { id: "gemi", category: "eligibility", page: 2, phrase: "γ.ε.μη" },
  { id: "turnover", category: "financial", page: 2, phrase: "κυκλο εργασιων", threshold: { kind: "turnover", value: 500000 } },
  { id: "balance", category: "financial", page: 2, phrase: "ισολογισμουσ" },
  { id: "similar", category: "experience", page: 3, phrase: "παρομοιεσ συμβασεισ", threshold: { kind: "project_value", value: 150000 } },
  { id: "pm", category: ["experience", "technical"], page: 3, phrase: "υπευθυνο εργου" },
  { id: "iso9001", category: "certification", page: 3, phrase: "iso 9001" },
  { id: "iso27001", category: "certification", page: 3, phrase: "iso 27001" },
  { id: "espd", category: ["eligibility", "submission"], page: 3, phrase: "εεεσ" },
  { id: "bid-guarantee", category: "guarantee", page: 4, phrase: "εγγυητικησ επιστολησ συμμετοχησ", threshold: { kind: "guarantee_pct", value: 2 } },
  { id: "perf-guarantee", category: "guarantee", page: 4, phrase: "καλησ εκτελεσησ" },
  { id: "taxisnet", category: "technical", page: 4, phrase: "taxisnet" },
  { id: "wcag", category: ["technical", "other"], page: 4, phrase: "wcag" },
  { id: "maintenance", category: ["technical", "other"], page: 4, phrase: "συντηρησησ" },
  { id: "eea", category: ["technical", "other"], page: 4, phrase: "ευρωπαικου οικονομικου χωρου" },
  { id: "tech-offer", category: ["submission", "technical"], page: 5, phrase: "τεχνικη προσφορα" },
  { id: "deadline-2", category: "deadline", page: 5, phrase: "22/01/2027" },
];

export const GOLD_CONTRADICTIONS = ["submission deadlines"];

/** Retrieval cases: question → page that must appear in top-k. */
export const RETRIEVAL_CASES = [
  { q: "Τι εγγυητική επιστολή συμμετοχής απαιτείται;", page: 4 },
  { q: "Ποιος είναι ο ελάχιστος κύκλος εργασιών;", page: 2 },
  { q: "Ποια πιστοποιητικά ISO απαιτούνται;", page: 3 },
  { q: "Πώς υποβάλλονται οι προσφορές και σε πόσους υποφακέλους;", page: 5 },
  { q: "Πόσο διαρκεί η σύμβαση;", page: 1 },
  { q: "What accessibility standard must the platform meet?", page: 4 },
];

/** Classification cases for the CPV-based tender relevance (tender_classification service). */
export const CLASSIFICATION_CASES = [
  { title: "Ανάπτυξη πληροφοριακού συστήματος διαχείρισης αιτημάτων", cpv: "72212000-4", expectDivision: "72" },
  { title: "Οδοποιία και ασφαλτοστρώσεις", cpv: "45233140-2", expectDivision: "45" },
  { title: "Προμήθεια φορητών υπολογιστών", cpv: "30213000-5", expectDivision: "30" },
];
