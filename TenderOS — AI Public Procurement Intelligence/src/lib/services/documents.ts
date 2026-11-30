import "server-only";
import { z } from "zod";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { deleteFile, saveFile } from "@/lib/db/files";
import { detectSections, detectType, extractPages, MAX_UPLOAD_BYTES, SUPPORTED_MIME, verifyMagic } from "@/lib/engine/parse";
import type { CompanyCapability, CompanyDocCategory, CompanyDocument, PageText, TenderDocument } from "@/lib/types";
import { consume } from "@/lib/billing/usage";
import { llmAvailable } from "@/lib/ai/config";
import { generateJson } from "@/lib/ai/providers";
import { PROMPTS } from "@/lib/ai/prompts";
import { hashInput, heuristicRun, recordAiRun } from "@/lib/ai/runs";
import { excerpt, normalize, parseAmounts } from "@/lib/text";
import { isGrounded } from "./analysis";
import { getOwned, getVisibleTender } from "./scope";

interface Actor { orgId: string; userId: string }

async function ingest(orgId: string, file: File) {
  if (file.size === 0) throw new Error("The file is empty.");
  if (file.size > MAX_UPLOAD_BYTES) throw new Error(`Files must be under ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
  const type = detectType(file.name, file.type);
  if (!type) throw new Error("Unsupported file type. Upload PDF, DOCX, XLSX, TXT or MD.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (!verifyMagic(buf, type)) throw new Error("The file content does not match its extension.");
  const { storageKey, sha256 } = saveFile(orgId, buf, SUPPORTED_MIME[type]);
  let pages: PageText[] = [];
  let error: string | undefined;
  try {
    pages = (await extractPages(buf, type)).pages;
    if (!pages.some((p) => p.text.trim().length > 20)) error = "No extractable text (the file may be a scanned image). OCR is not yet supported.";
  } catch (e) {
    error = `Text extraction failed: ${e instanceof Error ? e.message : "unknown error"}`;
  }
  const filename = file.name.replace(/[^\p{L}\p{N}._ ()-]/gu, "_").slice(0, 180);
  return { meta: { filename, mime: type, size: file.size, storageKey, sha256 }, pages, error };
}

export async function uploadTenderDocument(actor: Actor, tenderId: string, file: File): Promise<TenderDocument> {
  getVisibleTender(actor.orgId, tenderId);
  consume(actor.orgId, "documents_uploaded");
  const { meta, pages, error } = await ingest(actor.orgId, file);
  const doc: TenderDocument = {
    ...meta, id: newId(), orgId: actor.orgId, tenderId, uploadedBy: actor.userId, uploadedAt: nowIso(),
    pages, sections: detectSections(pages), status: error ? "failed" : "processing", error,
  };
  db().tenderDocuments.push(doc);
  persist();
  return doc;
}

export function deleteTenderDocument(actor: Actor, id: string) {
  const d = db();
  const doc = getOwned(d.tenderDocuments, actor.orgId, id, "Document");
  deleteFile(actor.orgId, doc.storageKey);
  d.tenderDocuments = d.tenderDocuments.filter((x) => x.id !== id);
  d.chunks = d.chunks.filter((c) => c.documentId !== id);
  d.requirements = d.requirements.filter((r) => !(r.documentId === id && r.verification === "unverified"));
  persist();
}

export const CompanyDocInput = z.object({
  category: z.enum(["company_profile", "financial", "certification", "contract", "technical", "registration", "tax_clearance", "social_security", "other"]),
  title: z.string().trim().min(1).max(200),
  issuedAt: z.string().optional(),
  expiresAt: z.string().optional(),
});

export async function uploadCompanyDocument(actor: Actor, file: File, input: z.infer<typeof CompanyDocInput>): Promise<{ doc: CompanyDocument; extracted: number }> {
  consume(actor.orgId, "documents_uploaded");
  const { meta, pages, error } = await ingest(actor.orgId, file);
  const doc: CompanyDocument = {
    ...meta, id: newId(), orgId: actor.orgId, category: input.category as CompanyDocCategory, title: input.title,
    issuedAt: input.issuedAt ? new Date(input.issuedAt).toISOString() : undefined,
    expiresAt: input.expiresAt ? new Date(input.expiresAt).toISOString() : undefined,
    uploadedBy: actor.userId, uploadedAt: nowIso(), pages,
    extractionStatus: error ? "failed" : "pending", extractionError: error,
  };
  db().companyDocuments.push(doc);
  persist();
  let extracted = 0;
  if (!error) {
    extracted = await extractCompanyCapabilities(actor, doc);
    doc.extractionStatus = "done";
    persist();
  }
  return { doc, extracted };
}

export function deleteCompanyDocument(actor: Actor, id: string) {
  const d = db();
  const doc = getOwned(d.companyDocuments, actor.orgId, id, "Document");
  deleteFile(actor.orgId, doc.storageKey);
  d.companyDocuments = d.companyDocuments.filter((x) => x.id !== id);
  // Pending extractions from this document are discarded; approved ones remain (they were human-reviewed).
  d.capabilities = d.capabilities.filter((c) => !(c.evidence?.documentId === id && c.status === "pending_review"));
  d.compliance.forEach((c) => { if (c.orgId === actor.orgId && c.companyDocumentId === id) { c.companyDocumentId = undefined; c.status = "missing"; } });
  persist();
}

type CapDraft = Pick<CompanyCapability, "kind" | "label" | "description" | "issuer" | "client" | "value" | "year" | "validUntil" | "evidence">;

/** Heuristic company-document extraction: certifications and turnover figures with page evidence. */
export function extractCompanyHeuristic(pages: PageText[], doc: { id: string; filename: string }): CapDraft[] {
  const out: CapDraft[] = [];
  const seen = new Set<string>();
  for (const p of pages) {
    for (const line of p.text.split(/\n|(?<=\.)\s+/)) {
      const l = line.trim();
      if (l.length < 6 || l.length > 400) continue;
      const n = normalize(l);
      for (const m of l.matchAll(/(?:EN\s)?ISO(?:\/IEC)?\s?(\d{4,5})(?::(\d{4}))?/gi)) {
        const label = `ISO ${m[1]}${m[2] ? `:${m[2]}` : ""}`;
        if (seen.has(label)) continue;
        seen.add(label);
        const valid = l.match(/(?:valid until|ισχύ\p{L}* έως|ισχυ\p{L}* εως|λήξη|expir\p{L}*)\D{0,12}(\d{1,2}[./-]\d{1,2}[./-]\d{4})/iu)?.[1];
        out.push({ kind: "certification", label, validUntil: valid ? toIso(valid) : undefined, evidence: { documentId: doc.id, filename: doc.filename, page: p.page, excerpt: excerpt(l) } });
      }
      if (/κυκλ[a-zα-ω]* εργασιων|turnover|πωλησεισ|revenue/.test(n)) {
        const amounts = parseAmounts(l);
        const year = l.match(/\b(20\d{2})\b/)?.[1];
        if (amounts.length && !seen.has(`fin:${year}`)) {
          seen.add(`fin:${year}`);
          out.push({ kind: "financial", label: `Annual turnover${year ? ` ${year}` : ""}`, value: Math.max(...amounts), year: year ? Number(year) : undefined, evidence: { documentId: doc.id, filename: doc.filename, page: p.page, excerpt: excerpt(l) } });
        }
      }
    }
  }
  return out;
}

function toIso(d: string) {
  const [a, b, c] = d.split(/[./-]/).map(Number);
  return new Date(Date.UTC(c, b - 1, a)).toISOString();
}

const COMPANY_SCHEMA = {
  type: "object", additionalProperties: false, required: ["items"],
  properties: { items: { type: "array", items: { type: "object", additionalProperties: false,
    required: ["kind", "label", "description", "issuer", "client", "value", "year", "valid_until", "page", "excerpt"],
    properties: {
      kind: { type: "string", enum: ["certification", "project", "financial", "resource", "service", "registration"] },
      label: { type: "string" }, description: { type: "string" }, issuer: { type: "string" }, client: { type: "string" },
      value: { type: "number", description: "EUR, 0 if none" }, year: { type: "integer", description: "0 if none" },
      valid_until: { type: "string", description: "ISO date or empty" }, page: { type: "integer" }, excerpt: { type: "string" },
    } } } },
};
const CompanyZ = z.object({ items: z.array(z.object({
  kind: z.enum(["certification", "project", "financial", "resource", "service", "registration"]),
  label: z.string(), description: z.string(), issuer: z.string(), client: z.string(), value: z.number(), year: z.number(),
  valid_until: z.string(), page: z.number(), excerpt: z.string(),
})) });

/** Extracted items are created as `pending_review` — they are never used until a person approves them. */
async function extractCompanyCapabilities(actor: Actor, doc: CompanyDocument): Promise<number> {
  let drafts: CapDraft[] = [];
  const started = Date.now();
  if (llmAvailable()) {
    try {
      consume(actor.orgId, "ai_analyses");
      const user = doc.pages.slice(0, 40).map((p) => `<page number="${p.page}">\n${p.text}\n</page>`).join("\n");
      const r = await generateJson({ system: PROMPTS.company_extraction.system, user: `Document: ${doc.filename} (${doc.category})\n${user}`, schema: COMPANY_SCHEMA, schemaName: "company_capabilities" });
      const parsed = CompanyZ.parse(r.data);
      recordAiRun({ orgId: actor.orgId, userId: actor.userId, service: "company_extraction", promptVersion: PROMPTS.company_extraction.version, provider: r.provider, model: r.model, inputHash: hashInput(doc.sha256), outputSummary: `${parsed.items.length} items`, latencyMs: r.latencyMs, tokensIn: r.tokensIn, tokensOut: r.tokensOut, costUsd: r.costUsd, status: "success" });
      drafts = parsed.items
        .filter((it) => { const pg = doc.pages.find((p) => p.page === it.page); return pg && isGrounded(it.excerpt, pg.text); })
        .map((it) => ({
          kind: it.kind, label: it.label, description: it.description || undefined, issuer: it.issuer || undefined, client: it.client || undefined,
          value: it.value > 0 ? it.value : undefined, year: it.year > 0 ? it.year : undefined,
          validUntil: it.valid_until && !Number.isNaN(Date.parse(it.valid_until)) ? new Date(it.valid_until).toISOString() : undefined,
          evidence: { documentId: doc.id, filename: doc.filename, page: it.page, excerpt: excerpt(it.excerpt) },
        }));
    } catch { drafts = []; }
  }
  if (!drafts.length) {
    drafts = extractCompanyHeuristic(doc.pages, doc);
    heuristicRun(actor.orgId, actor.userId, "company_extraction", doc.sha256, `${drafts.length} items`, Date.now() - started);
  }
  const d = db();
  for (const dr of drafts) {
    d.capabilities.push({ ...dr, id: newId(), orgId: actor.orgId, status: "pending_review", source: "extracted", createdAt: nowIso() });
  }
  persist();
  return drafts.length;
}
