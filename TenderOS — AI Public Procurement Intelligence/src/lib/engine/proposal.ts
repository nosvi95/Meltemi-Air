import type { BidSection, ClaimRef, CompanyCapability, CompanyProfile, Organisation, Tender, TenderRequirement } from "@/lib/types";
import { bestCpvMatch } from "@/lib/reference/cpv";

export const INPUT = (what: string) => `[[INPUT REQUIRED: ${what}]]`;

export interface Fact { id: string; type: ClaimRef["type"]; label: string; text: string }

/** Approved, citable facts. The proposal generator may only use these. */
export function approvedFacts(org: Organisation, profile: CompanyProfile, caps: CompanyCapability[]): Fact[] {
  const facts: Fact[] = [];
  facts.push({ id: "profile:name", type: "profile", label: "Legal name", text: `${org.legalName}${org.legalForm ? ` (${org.legalForm})` : ""}` });
  if (profile.description) facts.push({ id: "profile:description", type: "profile", label: "Company description", text: profile.description });
  if (profile.services.length) facts.push({ id: "profile:services", type: "profile", label: "Services", text: profile.services.join("; ") });
  if (profile.employees) facts.push({ id: "profile:employees", type: "profile", label: "Employees", text: `${profile.employees} employees` });
  if (profile.resources.length) facts.push({ id: "profile:resources", type: "profile", label: "Resources", text: profile.resources.join("; ") });
  for (const c of caps.filter((x) => x.status === "approved")) {
    const parts = [c.label, c.client && `client: ${c.client}`, c.year && `year: ${c.year}`, c.value && `value: €${c.value.toLocaleString("en")}`, c.issuer && `issuer: ${c.issuer}`, c.validUntil && `valid until ${c.validUntil.slice(0, 10)}`, c.description].filter(Boolean);
    facts.push({ id: `capability:${c.id}`, type: "capability", label: c.label, text: parts.join(", ") });
  }
  return facts;
}

export const SECTION_TEMPLATES = [
  { key: "understanding", title: "1. Understanding of the contract", reqCats: ["technical"] },
  { key: "company", title: "2. Company profile", reqCats: [] },
  { key: "experience", title: "3. Relevant experience", reqCats: ["experience"] },
  { key: "methodology", title: "4. Methodology and work plan", reqCats: ["technical"] },
  { key: "team", title: "5. Project team and resources", reqCats: [] },
  { key: "quality", title: "6. Quality assurance and certifications", reqCats: ["certification"] },
  { key: "compliance", title: "7. Requirements compliance matrix", reqCats: ["technical", "submission", "eligibility", "financial", "experience", "certification"] },
] as const;

type Draft = Pick<BidSection, "title" | "content" | "sources" | "missingInputs" | "requirementIds">;

/** Deterministic template drafting from approved facts only. */
export function draftSectionTemplate(
  key: (typeof SECTION_TEMPLATES)[number]["key"],
  tender: Tender, org: Organisation, profile: CompanyProfile, caps: CompanyCapability[], reqs: TenderRequirement[],
): Draft {
  const tpl = SECTION_TEMPLATES.find((t) => t.key === key)!;
  const approved = caps.filter((c) => c.status === "approved");
  const sources: ClaimRef[] = [];
  const missing: string[] = [];
  const need = (w: string) => { missing.push(w); return INPUT(w); };
  const relReqs = reqs.filter((r) => (tpl.reqCats as readonly string[]).includes(r.category) && r.verification !== "rejected");
  let content = "";

  switch (key) {
    case "understanding": {
      content = `The contracting authority, ${tender.authority}, seeks ${tender.title.toLowerCase()}.\n\n` +
        (tender.description ? `Scope as stated in the notice: ${tender.description}\n\n` : "") +
        `${org.legalName} has reviewed the tender documents and understands the key objectives as follows:\n\n- ${need("Key objectives of the authority in your own words")}\n- ${need("Main risks and how you will address them")}`;
      relReqs.slice(0, 5).forEach((r) => sources.push({ type: "tender_requirement", id: r.id, label: `p.${r.evidence.page}: ${r.text.slice(0, 60)}…` }));
      break;
    }
    case "company": {
      sources.push({ type: "profile", id: "profile:name", label: "Legal name" });
      content = `${org.legalName}${org.legalForm ? ` (${org.legalForm})` : ""}` + (org.city ? `, based in ${org.city}` : "") + ".\n\n";
      if (profile.description) { content += `${profile.description}\n\n`; sources.push({ type: "profile", id: "profile:description", label: "Company description" }); }
      else content += `${need("Company description")}\n\n`;
      if (profile.services.length) { content += `Core services: ${profile.services.join(", ")}.\n`; sources.push({ type: "profile", id: "profile:services", label: "Services" }); }
      if (profile.employees) { content += `Personnel: ${profile.employees} employees.\n`; sources.push({ type: "profile", id: "profile:employees", label: "Employees" }); }
      else content += `Personnel: ${need("Number of employees")}\n`;
      break;
    }
    case "experience": {
      const projects = approved
        .filter((c) => c.kind === "project")
        .map((p) => ({ p, s: p.cpvCodes?.length ? bestCpvMatch(tender.cpvCodes, p.cpvCodes).score : 0.5 }))
        .sort((a, b) => b.s - a.s || (b.p.value ?? 0) - (a.p.value ?? 0))
        .slice(0, 5);
      if (!projects.length) content = `${need("At least one approved, comparable project reference (client, year, value, scope)")}`;
      else {
        content = "The following completed contracts, recorded and approved in our company profile, are relevant to this tender:\n\n" +
          projects.map(({ p }) => {
            sources.push({ type: "capability", id: p.id, label: p.label });
            return `- **${p.label}**${p.client ? ` — ${p.client}` : ""}${p.year ? ` (${p.year})` : ""}${p.value ? `, contract value €${p.value.toLocaleString("en")}` : ""}.${p.description ? ` ${p.description}` : ""}`;
          }).join("\n") +
          `\n\nCompletion certificates: ${need("Confirm availability of good-execution certificates for each project")}`;
      }
      relReqs.forEach((r) => sources.push({ type: "tender_requirement", id: r.id, label: `p.${r.evidence.page}` }));
      break;
    }
    case "methodology": {
      content = `Our approach is organised in the following phases:\n\n1. Mobilisation — ${need("mobilisation activities and timing")}\n2. Delivery — ${need("delivery approach mapped to the technical specifications")}\n3. Quality control and acceptance — ${need("acceptance and testing approach")}\n4. Handover — ${need("handover, training and support")}\n\nIndicative schedule: ${need("Gantt or milestone schedule consistent with the contract duration" + (tender.durationMonths ? ` of ${tender.durationMonths} months` : ""))}`;
      relReqs.slice(0, 8).forEach((r) => sources.push({ type: "tender_requirement", id: r.id, label: `p.${r.evidence.page}: ${r.text.slice(0, 60)}…` }));
      break;
    }
    case "team": {
      content = "Proposed project team:\n\n| Role | Name | Qualifications |\n|---|---|---|\n" +
        `| Project manager | ${need("name")} | ${need("qualifications")} |\n| Key expert | ${need("name")} | ${need("qualifications")} |\n\n`;
      if (profile.resources.length) { content += `Available company resources: ${profile.resources.join("; ")}.`; sources.push({ type: "profile", id: "profile:resources", label: "Resources" }); }
      else content += `Equipment and resources: ${need("equipment / tools / facilities to be deployed")}`;
      break;
    }
    case "quality": {
      const certs = approved.filter((c) => c.kind === "certification" || c.kind === "registration");
      if (certs.length) {
        content = "The company holds the following certifications and registrations (copies attached):\n\n" + certs.map((c) => {
          sources.push({ type: "capability", id: c.id, label: c.label });
          return `- ${c.label}${c.issuer ? `, issued by ${c.issuer}` : ""}${c.validUntil ? `, valid until ${c.validUntil.slice(0, 10)}` : ""}`;
        }).join("\n");
      } else content = need("Quality management certifications (e.g. ISO 9001) held by the company");
      const unmatched = relReqs.filter((r) => !certs.some((c) => r.text.toLowerCase().includes(c.label.toLowerCase().split(" ")[0])));
      if (unmatched.length) content += `\n\nRequired by the tender but not evidenced in the profile:\n${unmatched.map((r) => `- ${r.text.slice(0, 160)} → ${need("evidence for this requirement")}`).join("\n")}`;
      relReqs.forEach((r) => sources.push({ type: "tender_requirement", id: r.id, label: `p.${r.evidence.page}` }));
      break;
    }
    case "compliance": {
      if (!relReqs.length) content = "No requirements extracted yet. Upload and analyse the tender documents to build the compliance matrix.";
      else content = "| # | Requirement (source) | Response | Reference |\n|---|---|---|---|\n" + relReqs.slice(0, 40).map((r, i) => {
        sources.push({ type: "tender_requirement", id: r.id, label: `p.${r.evidence.page}` });
        return `| ${i + 1} | ${r.text.replace(/\|/g, "/").slice(0, 140)} (p.${r.evidence.page}) | ${INPUT("response")} | ${INPUT("section / attachment")} |`;
      }).join("\n");
      if (relReqs.length) missing.push(`Responses for ${Math.min(40, relReqs.length)} requirements in the compliance matrix`);
      break;
    }
  }
  return { title: tpl.title, content, sources: dedupe(sources), missingInputs: [...new Set(missing)], requirementIds: relReqs.map((r) => r.id) };
}

function dedupe(s: ClaimRef[]) {
  return [...new Map(s.map((x) => [`${x.type}:${x.id}`, x])).values()];
}

/**
 * Hallucination guard for LLM drafts: every number (amounts, years, counts ≥ 2 digits)
 * and every ISO standard mentioned must appear in the supplied facts or tender text.
 * Unsupported tokens are returned so the UI can flag them.
 */
export function unsupportedClaims(draft: string, groundingText: string): string[] {
  const ground = groundingText.replace(/[.,\s]/g, "");
  const found = new Set<string>();
  const nums = draft.replace(/\[\[INPUT REQUIRED:[^\]]*\]\]/g, "").match(/\b\d[\d.,]{1,}\d\b|\biso\s?\d{4,5}\b/gi) ?? [];
  for (const n of nums) {
    const key = n.replace(/[.,\s]/g, "");
    if (!ground.toLowerCase().includes(key.toLowerCase())) found.add(n);
  }
  return [...found];
}
