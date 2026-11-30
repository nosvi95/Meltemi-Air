import "server-only";
import type { PageText } from "@/lib/types";

export const SUPPORTED_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "text/plain": ".txt",
  "text/markdown": ".md",
};

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export function detectType(filename: string, mime: string): keyof typeof SUPPORTED_MIME | null {
  const ext = filename.toLowerCase().split(".").pop();
  if (mime in SUPPORTED_MIME) return mime as keyof typeof SUPPORTED_MIME;
  if (ext === "pdf") return "application/pdf";
  if (ext === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (ext === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (ext === "txt") return "text/plain";
  if (ext === "md") return "text/markdown";
  return null;
}

/** Verify magic bytes so a renamed executable cannot pass as a PDF/Office file. */
export function verifyMagic(buf: Buffer, type: string): boolean {
  if (type === "application/pdf") return buf.subarray(0, 5).toString() === "%PDF-";
  if (type.includes("openxmlformats")) return buf[0] === 0x50 && buf[1] === 0x4b; // ZIP
  if (type.startsWith("text/")) return !buf.subarray(0, 4096).includes(0);
  return false;
}

const PART_CHARS = 3500;

/**
 * Extract text, preserving page boundaries.
 * - PDF: real page numbers.
 * - DOCX: Word has no fixed pagination; text is split into numbered parts (~1 page each) and labelled as such.
 * - XLSX: one "page" per worksheet.
 */
export async function extractPages(buf: Buffer, type: string): Promise<{ pages: PageText[]; pageKind: "page" | "part" | "sheet" }> {
  if (type === "application/pdf") {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: false });
    const pages = (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
    return { pages, pageKind: "page" };
  }
  if (type.includes("wordprocessingml")) {
    const mammoth = await import("mammoth");
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return { pages: splitParts(value), pageKind: "part" };
  }
  if (type.includes("spreadsheetml")) {
    const ExcelJS = (await import("exceljs")).default;
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const pages: PageText[] = [];
    wb.eachSheet((ws, idx) => {
      const lines: string[] = [`[${ws.name}]`];
      ws.eachRow((row) => {
        const vals = (row.values as unknown[]).slice(1).map((v) => cellText(v)).filter(Boolean);
        if (vals.length) lines.push(vals.join(" | "));
      });
      pages.push({ page: idx, text: lines.join("\n") });
    });
    return { pages, pageKind: "sheet" };
  }
  return { pages: splitParts(buf.toString("utf8")), pageKind: "part" };
}

function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text) return o.text;
    if (o.result !== undefined) return String(o.result);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
  }
  return String(v);
}

function splitParts(text: string): PageText[] {
  const paras = text.split(/\n{2,}/);
  const pages: PageText[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur.length + p.length > PART_CHARS && cur) {
      pages.push({ page: pages.length + 1, text: cur });
      cur = "";
    }
    cur += (cur ? "\n\n" : "") + p;
  }
  if (cur.trim()) pages.push({ page: pages.length + 1, text: cur });
  return pages;
}

export { detectSections, sectionAt } from "./sections";
