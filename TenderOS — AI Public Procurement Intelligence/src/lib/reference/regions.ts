/** Greek administrative regions (Περιφέρειες, NUTS-2) used for geographic matching. */
export const GR_REGIONS = [
  { key: "attica", en: "Attica", el: "Αττική", nuts: "EL30" },
  { key: "central_macedonia", en: "Central Macedonia", el: "Κεντρική Μακεδονία", nuts: "EL52" },
  { key: "thessaly", en: "Thessaly", el: "Θεσσαλία", nuts: "EL61" },
  { key: "crete", en: "Crete", el: "Κρήτη", nuts: "EL43" },
  { key: "western_greece", en: "Western Greece", el: "Δυτική Ελλάδα", nuts: "EL63" },
  { key: "central_greece", en: "Central Greece", el: "Στερεά Ελλάδα", nuts: "EL64" },
  { key: "peloponnese", en: "Peloponnese", el: "Πελοπόννησος", nuts: "EL65" },
  { key: "eastern_macedonia_thrace", en: "Eastern Macedonia and Thrace", el: "Ανατολική Μακεδονία και Θράκη", nuts: "EL51" },
  { key: "western_macedonia", en: "Western Macedonia", el: "Δυτική Μακεδονία", nuts: "EL53" },
  { key: "epirus", en: "Epirus", el: "Ήπειρος", nuts: "EL54" },
  { key: "ionian_islands", en: "Ionian Islands", el: "Ιόνια Νησιά", nuts: "EL62" },
  { key: "north_aegean", en: "North Aegean", el: "Βόρειο Αιγαίο", nuts: "EL41" },
  { key: "south_aegean", en: "South Aegean", el: "Νότιο Αιγαίο", nuts: "EL42" },
] as const;

export const NATIONWIDE = "ALL_GR";

export function regionLabel(key?: string) {
  if (!key) return "—";
  if (key === NATIONWIDE) return "All of Greece";
  return GR_REGIONS.find((r) => r.key === key)?.en ?? key;
}

export const SECTORS = [
  "Construction",
  "IT services",
  "Engineering",
  "Consulting",
  "Equipment supply",
  "Professional services",
  "Facility services",
  "Other",
] as const;
