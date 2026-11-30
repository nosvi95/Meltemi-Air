import "server-only";
import { db, newId, nowIso, persist } from "@/lib/db/store";
import { hashPassword } from "@/lib/auth/password";
import type { Tender } from "@/lib/types";
import { createOrganisation } from "@/lib/services/org";
import { detectSections } from "@/lib/engine/parse";
import { analyseTenderDocument } from "@/lib/services/analysis";
import { generateCompliance, runMatch, createDecision, createBid } from "@/lib/services/workflow";
import { DEFAULT_ASSUMPTIONS } from "@/lib/engine/decision";
import { saveFile } from "@/lib/db/files";
import { SAMPLE_DOC_FILENAME, SAMPLE_DOC_PAGES } from "./sample-document";

export const DEMO_EMAIL = "demo@tenderos.app";
export const DEMO_PASSWORD = "demo-tenderos-2026";

const day = 86_400_000;
const at = (offsetDays: number, hour = 12) => {
  const d = new Date(Date.now() + offsetDays * day);
  d.setUTCHours(hour, 0, 0, 0);
  return d.toISOString();
};

/** Fictional authorities — deliberately not real bodies. */
const SAMPLE_TENDERS: Omit<Tender, "id" | "ingestedAt" | "ownerOrgId" | "isSample" | "sourceKey" | "currency" | "language" | "status">[] = [
  { externalId: "SAMPLE-001", title: "Development of a citizen digital services platform", description: "Design, development and 12-month support of a web and mobile platform for municipal e-services with gov.gr authentication.", authority: "Municipality of Sampleton (fictional)", country: "GR", region: "attica", city: "Athens", cpvCodes: ["72212000-4", "72267000-4"], estimatedValue: 420000, contractType: "services", procedureType: "Open procedure", durationMonths: 18, publishedAt: at(-6), deadlineAt: at(46, 13) },
  { externalId: "SAMPLE-002", title: "Data centre network upgrade and managed support", description: "Supply and installation of network switches, firewalls and 24-month managed support for a regional hospital group.", authority: "Regional Health Authority Demo (fictional)", country: "GR", region: "central_macedonia", city: "Thessaloniki", cpvCodes: ["32400000-7", "72600000-6"], estimatedValue: 680000, contractType: "supplies", procedureType: "Open procedure", durationMonths: 24, publishedAt: at(-10), deadlineAt: at(21) },
  { externalId: "SAMPLE-003", title: "Road resurfacing works — municipal road network phase B", description: "Milling and asphalt resurfacing of approximately 14 km of municipal roads, including signage and road markings.", authority: "Municipality of Exampleville (fictional)", country: "GR", region: "thessaly", city: "Larissa", cpvCodes: ["45233140-2"], estimatedValue: 1250000, contractType: "works", procedureType: "Open procedure", durationMonths: 10, publishedAt: at(-3), deadlineAt: at(30) },
  { externalId: "SAMPLE-004", title: "Energy-efficiency renovation of school buildings", description: "Thermal insulation, window replacement and HVAC upgrades in three primary schools.", authority: "Demo Regional Unit (fictional)", country: "GR", region: "crete", city: "Heraklion", cpvCodes: ["45453000-7", "45331000-6"], estimatedValue: 890000, contractType: "works", procedureType: "Open procedure", durationMonths: 14, publishedAt: at(-12), deadlineAt: at(9) },
  { externalId: "SAMPLE-005", title: "Technical consultant for project management of EU-funded programme", description: "Project management office support, monitoring and reporting for a Recovery and Resilience Facility programme.", authority: "Sample Development Agency S.A. (fictional)", country: "GR", region: "attica", cpvCodes: ["79421000-1", "79411000-8"], estimatedValue: 240000, contractType: "services", procedureType: "Open procedure", durationMonths: 24, publishedAt: at(-1), deadlineAt: at(25) },
  { externalId: "SAMPLE-006", title: "Supply of laptops and peripherals for administrative staff", description: "Supply of 350 laptops, docking stations and monitors with 3-year warranty.", authority: "Ministry of Examples — General Directorate (fictional)", country: "GR", region: "attica", cpvCodes: ["30213000-5", "30200000-1"], estimatedValue: 310000, contractType: "supplies", procedureType: "Open procedure", durationMonths: 3, publishedAt: at(-15), deadlineAt: at(4) },
  { externalId: "SAMPLE-007", title: "Structural engineering design for a new sports centre", description: "Architectural and structural design studies, permits and tender documentation for a 2,500 m² indoor sports centre.", authority: "Municipality of Testopolis (fictional)", country: "GR", region: "western_greece", city: "Patras", cpvCodes: ["71320000-7", "71240000-2"], estimatedValue: 185000, contractType: "services", procedureType: "Open procedure", durationMonths: 12, publishedAt: at(-8), deadlineAt: at(19) },
  { externalId: "SAMPLE-008", title: "Helpdesk and IT support services for regional offices", description: "First and second-line IT support for 40 regional offices, including on-site visits.", authority: "Sample Social Insurance Fund (fictional)", country: "GR", region: "central_macedonia", cpvCodes: ["72253000-3"], estimatedValue: 150000, contractType: "services", procedureType: "Simplified procedure", durationMonths: 24, publishedAt: at(-20), deadlineAt: at(-2), },
  { externalId: "SAMPLE-009", title: "LED street-lighting replacement and smart control system", description: "Replacement of 6,000 luminaires with LED and installation of a remote management system.", authority: "Municipality of Placeholder Bay (fictional)", country: "GR", region: "south_aegean", cpvCodes: ["34928500-3", "45316100-6"], estimatedValue: 2100000, contractType: "works", procedureType: "Open procedure", durationMonths: 18, publishedAt: at(-4), deadlineAt: at(38) },
  { externalId: "SAMPLE-010", title: "Data management and open-data portal services", description: "Data cleansing, metadata cataloguing and operation of an open-data portal (CKAN) for 2 years.", authority: "Hellenic Demo Statistics Office (fictional)", country: "GR", region: "attica", cpvCodes: ["72322000-8", "72300000-8"], estimatedValue: 275000, contractType: "services", procedureType: "Open procedure", durationMonths: 24, publishedAt: at(-2), deadlineAt: at(33) },
  { externalId: "SAMPLE-011", title: "Cleaning services for administrative buildings", description: "Daily cleaning of four administrative buildings totalling 12,000 m².", authority: "Demo Port Authority (fictional)", country: "GR", region: "attica", cpvCodes: ["90910000-9"], estimatedValue: 520000, contractType: "services", procedureType: "Open procedure", durationMonths: 24, publishedAt: at(-7), deadlineAt: at(16) },
  { externalId: "SAMPLE-012", title: "Training programme in digital skills for public employees", description: "Design and delivery of blended training for 800 employees, including e-learning content.", authority: "Sample Centre for Public Administration (fictional)", country: "GR", region: "epirus", cpvCodes: ["80500000-9", "72212000-4"], estimatedValue: 130000, contractType: "services", procedureType: "Open procedure", durationMonths: 9, publishedAt: at(-5), deadlineAt: at(27) },
];

type G = typeof globalThis & { __tenderosSeeding?: Promise<void> };

export async function ensureSeeded() {
  if (process.env.TENDEROS_SEED === "false") return;
  const g = globalThis as G;
  if (db().tenders.some((t) => t.isSample)) return;
  g.__tenderosSeeding ??= seed().finally(() => { g.__tenderosSeeding = undefined; });
  await g.__tenderosSeeding;
}

async function seed() {
  const d = db();
  if (d.tenders.some((t) => t.isSample)) return;
  for (const t of SAMPLE_TENDERS) {
    d.tenders.push({ ...t, id: newId(), sourceKey: "demo_sample", isSample: true, ownerOrgId: null, currency: "EUR", language: "el", status: t.deadlineAt! < nowIso() ? "closed" : "open", ingestedAt: nowIso() });
  }
  persist();
  await seedDemoWorkspace();
}

async function seedDemoWorkspace() {
  const d = db();
  if (d.users.some((u) => u.email === DEMO_EMAIL)) return;
  const user = { id: newId(), email: DEMO_EMAIL, name: "Demo User", passwordHash: hashPassword(DEMO_PASSWORD), createdAt: nowIso() };
  d.users.push(user);
  const org = createOrganisation(user.id, { name: "Aegean Digital Works (sample company)", legalName: "Aegean Digital Works S.A. — SAMPLE", vatNumber: "", registryNumber: "SAMPLE-GEMH", legalForm: "S.A.", country: "GR", city: "Athens", region: "attica", sector: "IT services", size: "small" }, true);
  org.onboardingStep = 4;
  const profile = d.profiles.find((p) => p.orgId === org.id)!;
  Object.assign(profile, {
    description: "Sample software house delivering e-government platforms, data services and IT support to public bodies. (Fictional company used for demonstration.)",
    services: ["Custom software development", "Web and mobile platforms", "Data management", "IT support and maintenance", "gov.gr authentication integration"],
    cpvCodes: ["72212000-4", "72267000-4", "72322000-8", "72253000-3"],
    operatingRegions: ["ALL_GR"],
    employees: 28,
    annualTurnover: 1_350_000,
    turnoverHistory: [{ year: 2025, amount: 1_350_000 }, { year: 2024, amount: 1_120_000 }, { year: 2023, amount: 940_000 }],
    resources: ["Agile delivery team of 18 engineers", "ISO-certified QA process", "EU-hosted cloud infrastructure"],
    preferences: { minBudget: 50_000, maxBudget: 1_500_000, contractTypes: ["services", "supplies"], excludeKeywords: [], minDaysToDeadline: 14 },
    version: 2,
  });
  const cap = (x: Partial<import("@/lib/types").CompanyCapability>) => d.capabilities.push({ id: newId(), orgId: org.id, status: "approved", source: "manual", reviewedBy: user.id, reviewedAt: nowIso(), createdAt: nowIso(), kind: "project", label: "", ...x } as import("@/lib/types").CompanyCapability);
  cap({ kind: "certification", label: "ISO 9001:2015 Quality Management", issuer: "Sample Certification Body", validUntil: at(400) });
  cap({ kind: "certification", label: "ISO 27001:2022 Information Security", issuer: "Sample Certification Body", validUntil: at(20) });
  cap({ kind: "registration", label: "ΓΕΜΗ registration certificate", issuer: "General Commercial Registry" });
  cap({ kind: "project", label: "e-Permits portal for a regional authority", client: "Sample Region (fictional)", year: 2025, value: 210_000, cpvCodes: ["72212000-4"], description: "Online permit applications with TAXISnet authentication." });
  cap({ kind: "project", label: "Municipal citizen-request mobile app", client: "Sample Municipality (fictional)", year: 2024, value: 95_000, cpvCodes: ["72212000-4"] });
  cap({ kind: "project", label: "Data warehouse and BI dashboards", client: "Sample Agency (fictional)", year: 2023, value: 130_000, cpvCodes: ["72322000-8"] });
  d.capabilities.push({ id: newId(), orgId: org.id, kind: "certification", label: "ISO 14001:2015", issuer: "Sample Certification Body", status: "pending_review", source: "extracted", evidence: { filename: "SAMPLE_company_profile.txt", page: 1, excerpt: "The company is certified to ISO 14001:2015 (environmental management)." }, createdAt: nowIso() });

  const companyDocs: [string, import("@/lib/types").CompanyDocCategory, number | undefined][] = [
    ["Tax clearance certificate (sample)", "tax_clearance", 25],
    ["Social security clearance (sample)", "social_security", 5],
    ["ΓΕΜΗ certificate (sample)", "registration", undefined],
    ["Financial statements 2023–2025 (sample)", "financial", undefined],
    ["ISO 9001 certificate (sample)", "certification", 400],
  ];
  for (const [title, category, exp] of companyDocs) {
    const text = `SAMPLE DOCUMENT — ${title}. Fictional content for demonstration only.`;
    const buf = Buffer.from(text);
    const { storageKey, sha256 } = saveFile(org.id, buf, ".txt");
    d.companyDocuments.push({ id: newId(), orgId: org.id, category, title, filename: `${title.replace(/[^\w]+/g, "_")}.txt`, mime: "text/plain", size: buf.length, storageKey, sha256, uploadedBy: user.id, uploadedAt: nowIso(), expiresAt: exp ? at(exp) : undefined, pages: [{ page: 1, text }], extractionStatus: "done" });
  }
  persist();

  // Analyse the sample tender document end-to-end so every screen has content.
  const tender = d.tenders.find((t) => t.externalId === "SAMPLE-001")!;
  const pages = SAMPLE_DOC_PAGES.map((text, i) => ({ page: i + 1, text }));
  const buf = Buffer.from(SAMPLE_DOC_PAGES.join("\n\f\n"));
  const { storageKey, sha256 } = saveFile(org.id, buf, ".txt");
  const docId = newId();
  d.tenderDocuments.push({ id: docId, orgId: org.id, tenderId: tender.id, filename: SAMPLE_DOC_FILENAME.replace(".pdf", ".txt"), mime: "text/plain", size: buf.length, storageKey, sha256, uploadedBy: user.id, uploadedAt: nowIso(), pages, sections: detectSections(pages), status: "processing" });
  d.pipeline.push({ id: newId(), orgId: org.id, tenderId: tender.id, pipeline: "preparing", updatedAt: nowIso() });
  const other = d.tenders.find((t) => t.externalId === "SAMPLE-010")!;
  d.pipeline.push({ id: newId(), orgId: org.id, tenderId: other.id, pipeline: "watching", updatedAt: nowIso() });
  persist();
  const actor = { orgId: org.id, userId: user.id };
  // Force the deterministic engine for seed data so the demo is reproducible and costs nothing.
  const saved = { a: process.env.ANTHROPIC_API_KEY, o: process.env.OPENAI_API_KEY };
  delete process.env.ANTHROPIC_API_KEY; delete process.env.OPENAI_API_KEY;
  try {
    await analyseTenderDocument(actor, docId);
  } finally {
    if (saved.a) process.env.ANTHROPIC_API_KEY = saved.a;
    if (saved.o) process.env.OPENAI_API_KEY = saved.o;
  }
  for (const t of d.tenders.filter((x) => x.isSample)) runMatch(actor, t.id);
  generateCompliance(actor, tender.id);
  createDecision(actor, tender.id, DEFAULT_ASSUMPTIONS);
  createBid(actor, tender.id);
  d.tasks.push({ id: newId(), orgId: org.id, tenderId: tender.id, title: "Request bank guarantee letter (2%)", assigneeId: user.id, dueAt: at(20), status: "todo", createdBy: user.id, createdAt: nowIso() });
  d.tasks.push({ id: newId(), orgId: org.id, tenderId: tender.id, title: "Renew ISO 27001 certificate before deadline", assigneeId: user.id, dueAt: at(15), status: "in_progress", createdBy: user.id, createdAt: nowIso() });
  persist();
}
