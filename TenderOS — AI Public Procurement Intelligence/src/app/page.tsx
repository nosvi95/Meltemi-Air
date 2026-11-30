import Link from "next/link";
import { ArrowRight, CheckCircle2, FileSearch, Gauge, ListChecks, PenLine, Quote, ShieldCheck, Target } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge, ButtonLink } from "@/components/ui/primitives";
import { plans } from "@/lib/billing/plans";
import { demoLoginAction } from "./actions/auth";

export default function Landing() {
  const tiers = plans();
  return (
    <div className="bg-white">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-muted md:flex">
            <a href="#product" className="hover:text-ink">Product</a>
            <a href="#trust" className="hover:text-ink">How we use AI</a>
            <a href="#sources" className="hover:text-ink">Data sources</a>
            <a href="#pricing" className="hover:text-ink">Plans</a>
          </nav>
          <div className="flex items-center gap-2">
            <ButtonLink href="/login" variant="ghost" size="sm">Sign in</ButtonLink>
            <ButtonLink href="/signup" size="sm">Start free trial</ButtonLink>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-line bg-navy-950 text-white">
        <div className="absolute inset-0 opacity-[.07]" style={{ backgroundImage: "linear-gradient(#fff 1px,transparent 1px),linear-gradient(90deg,#fff 1px,transparent 1px)", backgroundSize: "48px 48px" }} />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-24">
          <div>
            <Badge tone="navy" className="border-white/20 bg-white/10">For Greek SMEs bidding on public contracts</Badge>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
              Find the right tenders. Understand the requirements. Know whether you qualify.
            </h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-white/70">
              TenderOS reads the διακήρυξη so your team doesn’t start from page one. Every requirement, score and draft paragraph links back to the clause or company record it came from.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/signup" size="lg" className="bg-white text-navy-900 hover:bg-white/90">Create your workspace <ArrowRight className="h-4 w-4" /></ButtonLink>
              <form action={demoLoginAction}>
                <button className="inline-flex h-11 items-center rounded-md border border-white/25 px-5 text-[15px] font-medium text-white hover:bg-white/10">Explore the sample workspace</button>
              </form>
            </div>
            <p className="mt-4 text-xs text-white/50">The sample workspace uses fictional companies and tenders, clearly marked as sample data.</p>
          </div>
          <HeroPreview />
        </div>
      </section>

      <section id="product" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="max-w-2xl text-3xl font-semibold tracking-tight">From notice to submission-ready pack, in one workspace.</h2>
        <p className="mt-3 max-w-2xl text-muted">Built around how Greek bid teams actually work: ΕΣΗΔΗΣ, ΤΕΥΔ, Law 4412/2016 selection criteria, guarantees and tight deadlines.</p>
        <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {[
            [Target, "Explainable matching", "A score per criterion — CPV, services, region, size, turnover, experience, certifications, deadline — with the evidence behind each."],
            [FileSearch, "Document intelligence", "Upload PDF, DOCX or XLSX. Requirements, thresholds and deadlines are extracted with page references; conflicting clauses are flagged."],
            [ListChecks, "Compliance workspace", "A checklist built from the tender and Greek baseline documents, mapped to your company files, owners and expiry dates."],
            [Gauge, "Go / No-Go", "A transparent recommendation from eligibility, economics, capacity and timeline — with your assumptions and your override."],
            [PenLine, "Bid preparation", "Proposal sections drafted only from approved company records, with gaps marked for input, version history and approvals."],
            [ShieldCheck, "Private by design", "Organisation-level isolation, role-based permissions, audit trails and EU-hosted infrastructure."],
          ].map(([Icon, title, body]) => {
            const I = Icon as typeof Target;
            return (
              <div key={title as string} className="bg-white p-6">
                <I className="h-5 w-5 text-accent-600" />
                <h3 className="mt-4 font-semibold">{title as string}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">{body as string}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="trust" className="border-y border-line bg-paper">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-semibold tracking-tight">AI you can audit.</h2>
            <p className="mt-3 text-muted">Public procurement leaves no room for invented facts. TenderOS is built on rules we don’t bend:</p>
          </div>
          <ul className="space-y-4 text-[15px]">
            {[
              "Every extracted requirement quotes the exact passage and page. If the quote can’t be found in the document, it’s discarded.",
              "A match score is a fit estimate, never a statement that you are legally eligible.",
              "Proposal drafts use only company information a person has approved. Missing facts become visible [[INPUT REQUIRED]] markers.",
              "Nothing is marked “verified” until a person verifies it. TenderOS never submits a bid on your behalf.",
              "Your documents are never used to answer another organisation’s questions.",
            ].map((t) => (
              <li key={t} className="flex gap-3"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-ok-700" /><span>{t}</span></li>
            ))}
          </ul>
        </div>
      </section>

      <section id="sources" className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <h2 className="text-3xl font-semibold tracking-tight">Honest about where data comes from.</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {[
            ["TED (EU)", "Official Search API. Above-threshold notices for Greece.", "API"],
            ["Διαύγεια", "Public open-data API for decisions and award history.", "API · in validation"],
            ["ΚΗΜΔΗΣ", "Import by ΑΔΑΜ with the published documents.", "Manual import"],
            ["ΕΣΗΔΗΣ", "Import by system number. We never automate submissions.", "Manual import"],
          ].map(([n, d, b]) => (
            <div key={n} className="flex items-start justify-between gap-4 rounded-lg border border-line p-5">
              <div><div className="font-semibold">{n}</div><p className="mt-1 text-sm text-muted">{d}</p></div>
              <Badge tone="neutral">{b}</Badge>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="border-t border-line bg-paper">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <h2 className="text-3xl font-semibold tracking-tight">Plans</h2>
          <p className="mt-2 text-muted">We’re setting prices together with our pilot customers. Every new workspace starts with a 14-day Professional trial.</p>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {tiers.map((t) => (
              <div key={t.key} className={`rounded-lg border bg-white p-5 ${t.key === "professional" ? "border-navy-900 ring-1 ring-navy-900" : "border-line"}`}>
                <div className="flex items-center justify-between"><div className="font-semibold">{t.name}</div>{t.key === "professional" && <Badge tone="navy">Trial</Badge>}</div>
                <p className="mt-1 text-sm text-muted">{t.tagline}</p>
                <div className="mt-4 text-lg font-semibold">{t.monthlyPriceEur === null ? "Pricing in validation" : `€${t.monthlyPriceEur}/mo`}</div>
                <ul className="mt-4 space-y-1.5 text-sm text-muted">
                  <li>{t.limits.members >= 1000 ? "Unlimited" : t.limits.members} team members</li>
                  <li>{t.limits.aiAnalysesPerMonth.toLocaleString("en")} AI analyses / month</li>
                  {t.limits.features.compliance && <li>Compliance workspace</li>}
                  {t.limits.features.bidWorkspace && <li>Bid preparation</li>}
                  {t.limits.features.advancedAnalytics && <li>Advanced analytics</li>}
                  {t.limits.features.customSources && <li>Custom sources & entities</li>}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <Logo />
          <div className="flex gap-5"><Link href="/legal/privacy" className="hover:text-ink">Privacy</Link><Link href="/legal/terms" className="hover:text-ink">Terms</Link><Link href="/login" className="hover:text-ink">Sign in</Link></div>
        </div>
      </footer>
    </div>
  );
}

function HeroPreview() {
  return (
    <div className="rounded-xl border border-white/10 bg-white p-5 text-ink shadow-2xl shadow-black/40">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><Badge tone="sample">Sample</Badge><span className="text-xs text-muted">Open procedure · CPV 72212000-4</span></div>
          <div className="mt-1.5 font-semibold leading-snug">Development of a citizen digital services platform</div>
          <div className="text-xs text-muted">Municipality of Sampleton (fictional) · €420,000</div>
        </div>
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-4 border-ok-700 text-sm font-semibold text-ok-700">78</div>
      </div>
      <div className="mt-4 space-y-2 text-[13px]">
        {[
          ["Industry relevance (CPV)", "Met", "ok"],
          ["Financial requirements", "Met", "ok"],
          ["Certifications", "ISO 27001 expires before deadline", "warn"],
          ["Previous experience", "1 of 2 projects ≥ €150k", "warn"],
        ].map(([l, s, t]) => (
          <div key={l} className="flex items-center justify-between rounded-md border border-line px-3 py-2">
            <span>{l}</span><Badge tone={t as "ok" | "warn"}>{s}</Badge>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2 rounded-md bg-paper p-3 text-[12px] text-muted">
        <Quote className="h-4 w-4 shrink-0" />
        <span>“…μέσο ετήσιο γενικό κύκλο εργασιών των τελευταίων τριών (3) ετών τουλάχιστον 500.000,00 €.” — <b>p.2, §2.3</b></span>
      </div>
    </div>
  );
}
