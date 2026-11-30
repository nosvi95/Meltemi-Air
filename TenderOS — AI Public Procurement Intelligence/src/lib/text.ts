/** Greek/English text utilities shared by extraction, retrieval and matching. */

/** Lowercase, strip diacritics (τόνοι), normalise final sigma. */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ς/g, "σ");
}

const STOP = new Set(
  normalize(
    "και του της των το τα την τη τον στο στη στην στον στα στισ στουσ για με απο από σε που ή η ο οι να θα ειναι είναι ως κατα κατά προσ προς επι επί δεν μη αυτο αυτή αυτη οπωσ όπως οτι ότι the a an of and or to in for on with by is are be as at from this that which shall must will any all its their per not",
  ).split(/\s+/),
);

export function tokenize(s: string): string[] {
  return normalize(s)
    .split(/[^a-z0-9α-ω]+/)
    .filter((t) => t.length > 1 && !STOP.has(t))
    .map(stem);
}

/** Very light suffix stripping so inflected Greek forms match (e.g. πιστοποιητικό/πιστοποιητικού). */
function stem(t: string): string {
  if (/^[α-ω]+$/.test(t) && t.length > 5) {
    return t.replace(/(ουσ|ων|ου|οσ|ησ|εσ|ασ|ια|ιο|οι|α|ο|η|ε|ι|υ)$/, "");
  }
  if (/^[a-z]+$/.test(t) && t.length > 5) return t.replace(/(ings|ing|ions|ion|ies|es|s|ed)$/, "");
  return t;
}

/**
 * Parse money amounts in Greek (1.200.000,00 €) and English (EUR 1,200,000.00) notation.
 * Returns amounts in EUR found in the string, in order.
 */
export function parseAmounts(s: string): number[] {
  const out: number[] = [];
  const re = /(?:€|eur|ευρω|ευρώ)\s*([0-9][0-9.,\s]*[0-9])|([0-9][0-9.,]*[0-9]|[0-9])\s*(?:€|eur\b|ευρω|ευρώ)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const raw = (m[1] ?? m[2]).replace(/\s/g, "");
    const v = parseNumber(raw);
    if (v !== null && v >= 100) out.push(v);
  }
  return out;
}

export function parseNumber(raw: string): number | null {
  let r = raw;
  const lastComma = r.lastIndexOf(",");
  const lastDot = r.lastIndexOf(".");
  if (lastComma > lastDot) {
    // Greek/EU: dots thousands, comma decimal
    r = r.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma !== -1) {
    r = r.replace(/,/g, "");
  } else if (lastDot !== -1 && /\.\d{3}$/.test(r) && !/\.\d{1,2}$/.test(r)) {
    r = r.replace(/\./g, ""); // 1.200.000
  } else if (lastComma !== -1 && /,\d{3}$/.test(r)) {
    r = r.replace(/,/g, "");
  } else {
    r = r.replace(",", ".");
  }
  const v = Number(r);
  return Number.isFinite(v) ? v : null;
}

const GREEK_NUMBERS: Record<string, number> = {
  ενα: 1, ενοσ: 1, δυο: 2, τρια: 3, τριων: 3, τεσσερα: 4, τεσσαρων: 4, πεντε: 5, εξι: 6, δεκα: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ten: 10,
};

/** "τελευταίων τριών (3) ετών" / "last three years" → 3 */
export function parseYears(s: string): number | null {
  const n = normalize(s);
  const m = n.match(/(?:τελευται[a-zα-ω0-9]*|last|past|previous)\s+([a-zα-ω0-9]+)\s*(?:\((\d+)\))?\s*(?:[a-zα-ω0-9]+\s+)?(?:ετ|χρον|year|fiscal|financial)/);
  if (!m) return null;
  if (m[2]) return Number(m[2]);
  if (/^\d+$/.test(m[1])) return Number(m[1]);
  return GREEK_NUMBERS[m[1]] ?? null;
}

export function parsePercent(s: string): number | null {
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) : null;
}

/** Dates as dd/mm/yyyy, dd.mm.yyyy, dd-mm-yyyy, yyyy-mm-dd with optional hh:mm. Returns ISO strings. */
export function parseDates(s: string): { iso: string; raw: string }[] {
  const out: { iso: string; raw: string }[] = [];
  const re = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[^0-9]{1,15}?(\d{1,2})[:.](\d{2}))?|\b(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    let y: number, mo: number, d: number, h = 0, mi = 0;
    if (m[3]) {
      d = +m[1]; mo = +m[2]; y = +m[3];
      if (m[4]) { h = +m[4]; mi = +m[5]; }
    } else {
      y = +m[6]; mo = +m[7]; d = +m[8];
      if (m[9]) { h = +m[9]; mi = +m[10]; }
    }
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) continue;
    // Interpret as Europe/Athens local time (UTC+2 winter / +3 summer — approximate with +2/+3 by month).
    const offset = mo >= 4 && mo <= 10 ? 3 : 2;
    const iso = new Date(Date.UTC(y, mo - 1, d, h - offset, mi)).toISOString();
    out.push({ iso, raw: m[0] });
  }
  return out;
}

export function excerpt(s: string, max = 300): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function jaccard(a: string[], b: string[]): number {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

/** Fraction of `needles` present in `haystack`. */
export function coverage(needles: string[], haystack: string[]): number {
  const H = new Set(haystack);
  const N = [...new Set(needles)];
  if (!N.length) return 0;
  return N.filter((n) => H.has(n)).length / N.length;
}

/** Interpret a wall-clock "YYYY-MM-DD[THH:mm]" as Europe/Athens local time and return ISO UTC. */
export function athensLocalToIso(s: string): string {
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(s)) return new Date(s).toISOString();
  const [d, t = "12:00"] = s.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const [h, mi] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, dd, h, mi);
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Athens", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(guess)).map((p) => [p.type, p.value]));
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute);
  return new Date(guess - (wall - guess)).toISOString();
}
