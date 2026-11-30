import { ProfileSchema } from "./org";

const lines = (v: FormDataEntryValue | null) => String(v ?? "").split(/\n|,/).map((s) => s.trim()).filter(Boolean);

export function parseProfileForm(fd: FormData) {
  return ProfileSchema.parse({
    description: String(fd.get("description") ?? ""),
    services: lines(fd.get("services")),
    cpvCodes: fd.getAll("cpvCodes").map(String).concat(lines(fd.get("cpvExtra"))).filter((c, i, a) => a.indexOf(c) === i),
    operatingRegions: fd.getAll("operatingRegions").map(String),
    employees: fd.get("employees") || undefined,
    annualTurnover: fd.get("annualTurnover") || undefined,
    resources: lines(fd.get("resources")),
    minBudget: fd.get("minBudget") || undefined,
    maxBudget: fd.get("maxBudget") || undefined,
    contractTypes: fd.getAll("contractTypes").map(String),
    excludeKeywords: lines(fd.get("excludeKeywords")),
    minDaysToDeadline: fd.get("minDaysToDeadline") || 10,
  });
}

