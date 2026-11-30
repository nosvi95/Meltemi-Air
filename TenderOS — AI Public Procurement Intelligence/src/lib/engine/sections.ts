import type { PageText } from "@/lib/types";

const HEADING = /^\s*((?:ΑΡΘΡΟ|Άρθρο|ΚΕΦΑΛΑΙΟ|Κεφάλαιο|Article|ARTICLE|Section|SECTION|Chapter|CHAPTER)\s+[0-9Α-Ωα-ωIVX.]+.*|(?:\d+\.){1,4}\d*\.?\s+[A-ZΑ-ΩΆ-Ώa-zα-ω].{2,100})$/;

export function detectSections(pages: PageText[]): { title: string; page: number }[] {
  const out: { title: string; page: number }[] = [];
  for (const p of pages) {
    for (const line of p.text.split(/\n/)) {
      const l = line.trim();
      if (l.length < 4 || l.length > 120) continue;
      if (/[.;:]$/.test(l) || /πρέπει|πρεπει|απαιτ|οφείλ|must|shall|required/i.test(l)) continue;
      if (HEADING.test(l)) out.push({ title: l.replace(/\s+/g, " "), page: p.page });
    }
  }
  return out.slice(0, 400);
}

export function sectionAt(sections: { title: string; page: number }[], page: number, text: string, pageText: string): string | undefined {
  // Last heading on or before this position.
  const idx = pageText.indexOf(text.slice(0, 40));
  let best: string | undefined;
  for (const s of sections) {
    if (s.page < page) best = s.title;
    else if (s.page === page) {
      const pos = pageText.indexOf(s.title.slice(0, 30));
      if (pos !== -1 && (idx === -1 || pos <= idx)) best = s.title;
    }
  }
  return best;
}
