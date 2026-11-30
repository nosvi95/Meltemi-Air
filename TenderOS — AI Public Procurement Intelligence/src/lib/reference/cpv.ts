/**
 * Curated subset of the Common Procurement Vocabulary (CPV 2008, Regulation (EC) 213/2008)
 * covering the initial target sectors. The full vocabulary (~9,450 codes) can be
 * loaded from the official SIMAP/EU Vocabularies distribution into the cpv_codes table.
 */
export interface CpvEntry { code: string; en: string; el: string }

export const CPV: CpvEntry[] = [
  { code: "45000000-7", en: "Construction work", el: "Κατασκευαστικές εργασίες" },
  { code: "45200000-9", en: "Works for complete or part construction and civil engineering work", el: "Εργασίες για πλήρεις ή μερικές κατασκευές και έργα πολιτικού μηχανικού" },
  { code: "45210000-2", en: "Building construction work", el: "Κατασκευαστικές εργασίες κτιρίων" },
  { code: "45231300-8", en: "Construction work for water and sewage pipelines", el: "Κατασκευαστικές εργασίες για αγωγούς ύδρευσης και αποχέτευσης" },
  { code: "45232400-6", en: "Sewer construction work", el: "Κατασκευαστικές εργασίες αποχετεύσεων" },
  { code: "45233000-9", en: "Construction, foundation and surface works for highways, roads", el: "Κατασκευαστικές εργασίες, εργασίες θεμελίωσης και εργασίες επιφανειών για αυτοκινητόδρομους και οδούς" },
  { code: "45233140-2", en: "Roadworks", el: "Οδικά έργα" },
  { code: "45262000-1", en: "Special trade construction works other than roof works", el: "Ειδικές εργασίες κατασκευής, εκτός από εργασίες στέγης" },
  { code: "45310000-3", en: "Electrical installation work", el: "Εργασίες ηλεκτρολογικής εγκατάστασης" },
  { code: "45316100-6", en: "Installation of outdoor illumination equipment", el: "Εγκατάσταση εξοπλισμού εξωτερικού φωτισμού" },
  { code: "45330000-9", en: "Plumbing and sanitary works", el: "Υδραυλικές εργασίες και εργασίες εγκατάστασης ειδών υγιεινής" },
  { code: "45331000-6", en: "Heating, ventilation and air-conditioning installation work", el: "Εργασίες εγκατάστασης θέρμανσης, εξαερισμού και κλιματισμού" },
  { code: "45400000-1", en: "Building completion work", el: "Εργασίες αποπεράτωσης κτιρίων" },
  { code: "45443000-4", en: "Facade work", el: "Εργασίες προσόψεων" },
  { code: "45453000-7", en: "Overhaul and refurbishment work", el: "Εργασίες γενικής επισκευής και ανακαίνισης" },
  { code: "71000000-8", en: "Architectural, construction, engineering and inspection services", el: "Αρχιτεκτονικές, κατασκευαστικές, τεχνικές υπηρεσίες και υπηρεσίες επιθεώρησης" },
  { code: "71240000-2", en: "Architectural, engineering and planning services", el: "Αρχιτεκτονικές υπηρεσίες, υπηρεσίες μηχανικού και υπηρεσίες σχεδιασμού" },
  { code: "71300000-1", en: "Engineering services", el: "Υπηρεσίες μηχανικού" },
  { code: "71320000-7", en: "Engineering design services", el: "Υπηρεσίες σχεδιασμού τεχνικών έργων" },
  { code: "71356000-8", en: "Technical services", el: "Τεχνικές υπηρεσίες" },
  { code: "71520000-9", en: "Construction supervision services", el: "Υπηρεσίες επίβλεψης κατασκευών" },
  { code: "72000000-5", en: "IT services: consulting, software development, Internet and support", el: "Υπηρεσίες τεχνολογίας πληροφοριών: παροχή συμβουλών, ανάπτυξη λογισμικού, Διαδίκτυο και υποστήριξη" },
  { code: "72200000-7", en: "Software programming and consultancy services", el: "Υπηρεσίες προγραμματισμού λογισμικού και παροχής συμβουλών" },
  { code: "72212000-4", en: "Programming services of application software", el: "Υπηρεσίες προγραμματισμού λογισμικού εφαρμογών" },
  { code: "72222300-0", en: "Information technology services", el: "Υπηρεσίες τεχνολογίας πληροφοριών" },
  { code: "72253000-3", en: "Helpdesk and support services", el: "Υπηρεσίες γραφείου αρωγής και υποστήριξης" },
  { code: "72260000-5", en: "Software-related services", el: "Υπηρεσίες σχετικές με το λογισμικό" },
  { code: "72267000-4", en: "Software maintenance and repair services", el: "Υπηρεσίες συντήρησης και επισκευής λογισμικού" },
  { code: "72300000-8", en: "Data services", el: "Υπηρεσίες δεδομένων" },
  { code: "72322000-8", en: "Data management services", el: "Υπηρεσίες διαχείρισης δεδομένων" },
  { code: "72400000-4", en: "Internet services", el: "Υπηρεσίες Διαδικτύου" },
  { code: "72500000-0", en: "Computer-related services", el: "Υπηρεσίες σχετικές με την πληροφορική" },
  { code: "72600000-6", en: "Computer support and consultancy services", el: "Υπηρεσίες υποστήριξης ηλεκτρονικών υπολογιστών και παροχής συμβουλών" },
  { code: "48000000-8", en: "Software package and information systems", el: "Πακέτα λογισμικού και συστήματα πληροφορικής" },
  { code: "48600000-4", en: "Database and operating software package", el: "Πακέτα λογισμικού βάσεων δεδομένων και λειτουργίας" },
  { code: "30200000-1", en: "Computer equipment and supplies", el: "Εξοπλισμός και είδη υπολογιστών" },
  { code: "30213000-5", en: "Personal computers", el: "Προσωπικοί υπολογιστές" },
  { code: "32400000-7", en: "Networks", el: "Δίκτυα" },
  { code: "31500000-1", en: "Lighting equipment and electric lamps", el: "Συσκευές φωτισμού και ηλεκτρικοί λαμπτήρες" },
  { code: "34928500-3", en: "Street-lighting equipment", el: "Εξοπλισμός οδικού φωτισμού" },
  { code: "09331200-0", en: "Solar photovoltaic modules", el: "Ηλιακές φωτοβολταϊκές μονάδες" },
  { code: "33100000-1", en: "Medical equipments", el: "Ιατρικές συσκευές" },
  { code: "34100000-8", en: "Motor vehicles", el: "Μηχανοκίνητα οχήματα" },
  { code: "50000000-5", en: "Repair and maintenance services", el: "Υπηρεσίες επισκευής και συντήρησης" },
  { code: "79000000-4", en: "Business services: law, marketing, consulting, recruitment, printing and security", el: "Υπηρεσίες επιχειρήσεων: νομικές υπηρεσίες, μάρκετινγκ, παροχή συμβουλών, πρόσληψη προσωπικού, εκτύπωση και ασφάλεια" },
  { code: "79342000-3", en: "Marketing services", el: "Υπηρεσίες μάρκετινγκ" },
  { code: "79400000-8", en: "Business and management consultancy and related services", el: "Υπηρεσίες παροχής επιχειρηματικών συμβουλών και συμβουλών διαχείρισης και συναφείς υπηρεσίες" },
  { code: "79410000-1", en: "Business and management consultancy services", el: "Υπηρεσίες παροχής επιχειρηματικών συμβουλών και συμβουλών διαχείρισης" },
  { code: "79411000-8", en: "General management consultancy services", el: "Υπηρεσίες παροχής γενικών συμβουλών διαχείρισης" },
  { code: "79421000-1", en: "Project-management services other than for construction work", el: "Υπηρεσίες διαχείρισης έργων εκτός των κατασκευαστικών" },
  { code: "80500000-9", en: "Training services", el: "Υπηρεσίες κατάρτισης" },
  { code: "90910000-9", en: "Cleaning services", el: "Υπηρεσίες καθαρισμού" },
];

export const CPV_BY_CODE = new Map(CPV.map((c) => [c.code, c]));

export function cpvLabel(code: string): string {
  return CPV_BY_CODE.get(code)?.en ?? code;
}

/** Digits before the check digit, e.g. "72212000-4" → "72212000". */
export function cpvDigits(code: string): string {
  return code.split("-")[0].replace(/\D/g, "").padEnd(8, "0");
}

/**
 * Hierarchical similarity between two CPV codes.
 * Same division (2 digits) 0.4, group (3) 0.6, class (4) 0.8, category (5) 0.9, identical 1.0.
 * A broader code (e.g. 72000000) covers its descendants at 0.85.
 */
export function cpvSimilarity(a: string, b: string): number {
  const A = cpvDigits(a), B = cpvDigits(b);
  if (A === B) return 1;
  const sigA = A.replace(/0+$/, ""), sigB = B.replace(/0+$/, "");
  if (sigA.length >= 2 && sigB.length >= 2 && (sigB.startsWith(sigA) || sigA.startsWith(sigB))) return 0.85;
  let common = 0;
  while (common < 8 && A[common] === B[common]) common++;
  if (common >= 5) return 0.9;
  if (common === 4) return 0.8;
  if (common === 3) return 0.6;
  if (common === 2) return 0.4;
  return 0;
}

export function bestCpvMatch(tenderCodes: string[], companyCodes: string[]) {
  let best = { score: 0, tender: "", company: "" };
  for (const t of tenderCodes) for (const c of companyCodes) {
    const s = cpvSimilarity(t, c);
    if (s > best.score) best = { score: s, tender: t, company: c };
  }
  return best;
}
