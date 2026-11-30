# Product Vision — TenderOS

> **Find the right tenders. Understand the requirements. Know whether you qualify. Prepare your bid with confidence.**

Legend used across all docs: **[FACT]** verified, with source · **[HYPOTHESIS]** believed true, to be tested with customers · **[ASSUMPTION]** taken as given for design, revisit if wrong · **[PROPOSED]** not yet built.

## Problem
Greek SMEs that sell to the public sector spend a large share of bid effort on low-value work: finding relevant notices across several portals, reading long διακηρύξεις to find the selection criteria, checking whether they qualify, chasing certificates that expire, and assembling technical proposals from scratch.

- **[FACT]** Greek public procurement is governed by Law 4412/2016, which transposes Directives 2014/24/EU and 2014/25/EU.
- **[FACT]** Electronic tenders are run on ΕΣΗΔΗΣ (portal.eprocurement.gov.gr). Contract notices and contracts are recorded in ΚΗΜΔΗΣ. Administrative decisions are published on Διαύγεια. Notices above EU thresholds also appear on TED.
- **[HYPOTHESIS]** The most painful steps for an SME are (1) qualification checking against selection criteria and (2) assembling the compliance pack, more than discovery itself.
- **[HYPOTHESIS]** SMEs with 5–100 employees that bid 10+ times per year will pay for a tool that saves 30%+ of preparation time and reduces disqualification risk.

## Vision
TenderOS is the procurement operating system for SMEs. It is a single workspace from notice to submission-ready pack, built on **trust**:

1. **Explainable.** Every score is broken down by criterion with the evidence behind it.
2. **Grounded.** Every requirement and answer cites the document, page and exact excerpt. Ungrounded AI output is discarded.
3. **Honest.** A match score is never presented as legal eligibility. Nothing is "verified" until a person verifies it. Sample data is always badged.
4. **Human-in-the-loop.** Drafts use only approved company facts. Missing facts are flagged, never invented. TenderOS never submits bids.

## Who it is for (initial)
Greek SMEs in construction, IT services, engineering, consulting, equipment supply and professional services (see PERSONAS.md).

## What success looks like (12 months)
- **[PROPOSED target]** 30 paying SMEs from a 10-company design-partner pilot.
- **[PROPOSED target]** Median bid preparation time cut by ≥30% versus the customer's own baseline.
- **[PROPOSED target]** Requirement extraction recall ≥90% on a held-out set of real Greek tenders.

## Expansion path
Greece → Cyprus (same language and a similar legal basis) → other EU markets through TED plus a country source adapter per national portal. The source-adapter architecture, multilingual extraction and CPV-based matching were designed for this from day one.
