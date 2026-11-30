/**
 * End-to-end smoke test of the full SME workflow against a running server.
 * Usage: BASE_URL=http://localhost:3100 SHOTS=/path NODE_PATH=$(npm root -g) node tests/e2e/flow.cjs
 */
const { chromium } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");

const BASE = process.env.BASE_URL || "http://localhost:3100";
const SHOTS = process.env.SHOTS || path.join(__dirname, "shots");
fs.mkdirSync(SHOTS, { recursive: true });
// Playwright cannot attach files from paths containing non-ASCII characters (the project
// folder name contains an em dash), so the fixture is copied to the ASCII screenshots dir.
const PDF = path.join(SHOTS, "sample-tender.pdf");
fs.copyFileSync(path.join(__dirname, "..", "..", "samples", "SAMPLE_Diakiryxi_Psifiakes_Ypiresies.pdf"), PDF);
const stamp = Date.now();
const results = [];
const ok = (name, cond, extra = "") => { results.push({ name, pass: !!cond, extra }); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`); };

async function expectText(page, text, name) {
  try { await page.getByText(text, { exact: false }).first().waitFor({ timeout: 15000 }); ok(name, true); }
  catch { ok(name, false, `"${text}" not found on ${page.url()}`); }
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctxA.newPage();
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  const shot = (n) => page.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: true });

  // 1. Landing + signup
  await page.goto(BASE);
  await expectText(page, "Find the right tenders", "landing renders");
  await shot("01-landing");
  await page.goto(`${BASE}/signup`);
  await page.fill('input[name="name"]', "Eleni Papadopoulou");
  await page.fill('input[name="email"]', `owner${stamp}@example.com`);
  await page.fill('input[name="password"]', "correct-horse-battery");
  await page.check('input[name="consent"]');
  await page.click('button[type="submit"]');
  await page.waitForURL(/onboarding/, { timeout: 15000 });
  ok("signup → onboarding", page.url().includes("/onboarding"));

  // 2. Onboarding
  await page.fill('input[name="name"]', "Hellas Software");
  await page.fill('input[name="legalName"]', "Hellas Software Μονοπρόσωπη ΙΚΕ");
  await page.fill('input[name="vatNumber"]', "12345678");
  await page.click('button[type="submit"]');
  await expectText(page, "Greek VAT numbers", "VAT validation error shown");
  await page.fill('input[name="vatNumber"]', "123456789");
  await page.click('button[type="submit"]');
  await page.getByRole("heading", { name: "What do you deliver, and where?" }).waitFor({ timeout: 15000 });
  ok("onboarding step 1 saved", true);
  await page.fill('textarea[name="description"]', "We build web platforms, e-government portals and data services for public organisations across Greece.");
  await page.fill('textarea[name="services"]', "Custom software development\nWeb platforms\nData management");
  await page.check('input[value="72212000-4"]');
  await page.check('input[value="72322000-8"]');
  await page.check('input[value="ALL_GR"]');
  await page.fill('input[name="annualTurnover"]', "380000");
  await page.fill('input[name="employees"]', "14");
  await page.check('input[name="contractTypes"][value="services"]');
  await shot("02-onboarding-profile");
  await page.click('button[type="submit"]');
  await page.getByRole("heading", { name: "Add your credentials" }).waitFor({ timeout: 15000 });
  await page.selectOption('select[name="kind"]', "project");
  await page.fill('input[name="label"]', "Municipal e-services portal");
  await page.fill('input[name="client"]', "A regional authority");
  await page.fill('input[name="value"]', "120000");
  await page.fill('input[name="year"]', "2025");
  await page.fill('input[name="cpvCodes"]', "72212000-4");
  await page.getByRole("button", { name: "Add to profile" }).click();
  await expectText(page, "Added “Municipal e-services portal”", "credential added in onboarding");
  await page.getByRole("button", { name: "Finish setup" }).click();
  await page.waitForURL(`${BASE}/app`, { timeout: 15000 });
  await expectText(page, "Good", "dashboard after onboarding");
  await shot("03-dashboard-new-org");

  // 3. Discovery
  await page.goto(`${BASE}/app/tenders?q=platform`);
  await expectText(page, "citizen digital services platform", "keyword search finds sample tender");
  await page.goto(`${BASE}/app/tenders`);
  await page.getByRole("button", { name: "Score all open tenders" }).click();
  await expectText(page, "Scored", "score all tenders");
  await page.goto(`${BASE}/app/tenders?sort=match&contractType=services`);
  await shot("04-discovery");

  // 4. Manual import (private tender)
  await page.goto(`${BASE}/app/tenders/import`);
  await page.fill('input[name="externalId"]', `26PROC${stamp}`.slice(0, 20));
  await page.fill('input[name="title"]', "Ανάπτυξη πλατφόρμας ψηφιακών υπηρεσιών δημότη (imported test)");
  await page.fill('input[name="authority"]', "Test Authority");
  await page.fill('input[name="cpvCodes"]', "72212000-4");
  await page.fill('input[name="estimatedValue"]', "420000");
  await page.selectOption('select[name="region"]', "attica");
  await page.fill('input[name="deadlineAt"]', "2027-01-15T15:00");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/documents$/, { timeout: 15000 });
  const tenderUrl = page.url().replace(/\/documents$/, "");
  const tenderId = tenderUrl.split("/").pop();
  ok("manual import → documents tab", true, tenderId);
  await expectText(page, "15 Jan 2027, 15:00", "deadline stored in Athens time");

  // 5. Upload real PDF → extraction
  await page.setInputFiles('input[name="files"]', PDF);
  await page.getByRole("button", { name: "Upload & analyse" }).click();
  await expectText(page, "requirements, ", "upload result message");
  await page.waitForTimeout(800);
  await page.reload();
  await expectText(page, "Potential contradictions", "contradiction detected from PDF");
  await expectText(page, "€500,000", "turnover threshold extracted from PDF");
  const reqRows = await page.locator("table tbody tr").count();
  ok("requirements extracted from PDF", reqRows >= 15, `${reqRows} rows`);
  await page.getByPlaceholder("Τι εγγυητική").fill("Τι εγγυητική επιστολή συμμετοχής απαιτείται;");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expectText(page, "Grounded in the documents", "Q&A grounded answer");
  await expectText(page, "p.4", "Q&A cites page 4");
  await page.getByPlaceholder("Τι εγγυητική").fill("What is the colour of the mayor's car?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expectText(page, "could not be verified", "Q&A refuses unsupported question");
  await shot("05-documents");

  // 6. Match explanation
  await page.goto(`${tenderUrl}/match`);
  await expectText(page, "not a legal eligibility determination", "eligibility disclaimer shown");
  await expectText(page, "below the stated minimum of €500,000", "turnover gap explained");
  await shot("06-match");

  // 7. Compliance
  await page.goto(`${tenderUrl}/compliance`);
  await page.getByRole("button", { name: "Generate checklist" }).click();
  await expectText(page, "item(s) added", "checklist generated");
  await page.reload();
  const firstItem = page.locator("li").filter({ has: page.locator('select[name="status"]') }).first();
  await firstItem.locator('select[name="status"]').selectOption("verified");
  await firstItem.getByRole("button", { name: "Save" }).click();
  await expectText(page, "Attach the supporting company document", "cannot verify without document");
  await shot("07-compliance");

  // 8. Go/No-Go
  await page.goto(`${tenderUrl}/decision`);
  await page.getByRole("button", { name: "Evaluate Go / No-Go" }).click();
  await expectText(page, "Recommendation:", "decision computed");
  await page.reload();
  await expectText(page, "Blocking", "blocking factor shown");
  await page.selectOption('select[name="decision"]', "go");
  await page.fill('textarea[name="reason"]', "We will bid in a consortium with a partner that meets the turnover criterion.");
  await page.getByRole("button", { name: "Record override" }).click();
  await expectText(page, "Override recorded", "override recorded");
  await page.reload();
  await shot("08-decision");

  // 9. Bid workspace
  await page.getByRole("button", { name: "Start bid workspace" }).click();
  await page.waitForURL(/\/app\/bids\//, { timeout: 15000 });
  const bidUrl = page.url();
  await expectText(page, "INPUT REQUIRED", "draft marks missing inputs");
  await page.getByRole("link", { name: "2. Company profile" }).click();
  await expectText(page, "Hellas Software", "company section uses approved profile");
  await page.getByRole("link", { name: "Edit" }).click();
  await page.waitForSelector('textarea[name="content"]');
  const content = await page.inputValue('textarea[name="content"]');
  await page.fill('textarea[name="content"]', content.replace(/\[\[INPUT REQUIRED:[^\]]*\]\]/g, "14 employees"));
  await page.fill('input[name="note"]', "Filled staff numbers");
  await page.getByRole("button", { name: "Save version" }).click();
  await expectText(page, "Saved as a new version", "section saved with version");
  await page.goto(bidUrl.split("?")[0] + "?s=" + new URL(page.url()).searchParams.get("s"));
  await page.getByRole("button", { name: "Approve section" }).click();
  await page.waitForTimeout(800);
  await page.reload();
  await expectText(page, "Filled staff numbers", "version history updated");
  await page.getByRole("link", { name: "1. Understanding of the contract" }).click();
  await page.getByRole("button", { name: "Approve section" }).click();
  await expectText(page, "missing input", "approval blocked while inputs missing");
  await page.fill('textarea[name="text"]', "Please add the risk analysis.");
  await page.getByRole("button", { name: "Comment" }).click();
  await expectText(page, "Please add the risk analysis.", "review comment added");
  const exp = await page.request.get(bidUrl.replace("/app/bids/", "/api/bids/").split("?")[0] + "/export");
  const md = await exp.text();
  ok("bid export markdown", exp.status() === 200 && md.includes("DRAFT generated by TenderOS"), `${md.length} chars`);
  await shot("09-bid");

  // 10. Company document upload → extraction review
  const certFile = path.join(SHOTS, "company-cert.txt");
  fs.writeFileSync(certFile, "Πιστοποιητικό συστήματος διαχείρισης ποιότητας\nΗ εταιρεία είναι πιστοποιημένη κατά EN ISO 9001:2015, ισχύει έως 31/12/2027.\nΚύκλος εργασιών 2025: 610.000,00 €\n");
  await page.goto(`${BASE}/app/company/documents`);
  await page.setInputFiles('input[name="file"]', certFile);
  await page.fill('input[name="title"]', "ISO 9001 certificate");
  await page.fill('input[name="expiresAt"]', "2027-12-31");
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expectText(page, "waiting for your review", "company doc extraction pending review");
  await page.goto(`${BASE}/app/company`);
  await expectText(page, "Review extracted information", "review panel shown");
  await page.locator("li", { hasText: "Annual turnover 2025" }).getByRole("button", { name: "Approve" }).click();
  await page.waitForTimeout(800);
  await page.goto(`${tenderUrl}/match`);
  await expectText(page, "meets the stated minimum of €500,000", "approved turnover changes match");

  // 11. Team: invite a viewer, check permissions and isolation
  await page.goto(`${BASE}/app/team`);
  await page.fill('input[name="email"]', `viewer${stamp}@example.com`);
  await page.selectOption('select[name="role"]', "viewer");
  await page.getByRole("button", { name: "Add member" }).click();
  await expectText(page, "Temporary password", "invite shows temp password");
  const msg = await page.locator("[role=status]", { hasText: "Temporary password" }).first().innerText();
  const temp = msg.match(/Temporary password: (\S+)/)[1];
  await shot("10-team");

  const ctxV = await browser.newContext();
  const v = await ctxV.newPage();
  await v.goto(`${BASE}/login`);
  await v.fill('input[name="email"]', `viewer${stamp}@example.com`);
  await v.fill('input[name="password"]', temp);
  await v.click('button[type="submit"]');
  await v.waitForURL(`${BASE}/app`, { timeout: 15000 });
  await v.goto(`${tenderUrl}/compliance`);
  ok("viewer has no edit controls", (await v.getByRole("button", { name: /Generate checklist|Update from requirements/ }).count()) === 0);

  // Isolation: the demo org must not see org A's private tender or files
  const ctxD = await browser.newContext();
  const dpage = await ctxD.newPage();
  await dpage.goto(`${BASE}/login`);
  await dpage.getByRole("button", { name: "Explore the sample workspace" }).click();
  await dpage.waitForURL(`${BASE}/app`, { timeout: 30000 });
  const r = await dpage.goto(`${tenderUrl}`);
  ok("other org cannot open private tender", r.status() === 404 || (await dpage.getByText("doesn’t exist or you don’t have access").count()) > 0, `status ${r.status()}`);
  const docLink = await page.goto(`${tenderUrl}/documents`).then(() => page.locator('a[href^="/api/files/tender/"]').first().getAttribute("href"));
  const cross = await dpage.request.get(`${BASE}${docLink}`);
  ok("other org cannot download file", cross.status() === 404, `status ${cross.status()}`);
  await dpage.goto(`${BASE}/app/tenders/import`);

  // 12. Demo workspace screens
  for (const [p, n] of [["/app", "11-demo-dashboard"], ["/app/tenders", "12-demo-discovery"], ["/app/calendar", "13-calendar"], ["/app/analytics", "14-analytics"], ["/app/settings?tab=ai", "15-settings-ai"], ["/app/settings?tab=sources", "16-sources"], ["/app/company", "17-company"], ["/app/bids", "18-bids"]]) {
    const res = await dpage.goto(`${BASE}${p}`);
    ok(`demo ${p} renders`, res.status() === 200);
    await dpage.screenshot({ path: path.join(SHOTS, `${n}.png`), fullPage: true });
  }
  await dpage.goto(`${BASE}/app/tenders`);
  await dpage.getByRole("link", { name: "Development of a citizen digital services platform" }).click();
  await dpage.waitForURL(/tenders\//);
  await dpage.goto(dpage.url() + "/match");
  await dpage.screenshot({ path: path.join(SHOTS, "19-demo-match.png"), fullPage: true });
  await dpage.goto(dpage.url().replace("/match", "/documents"));
  await dpage.screenshot({ path: path.join(SHOTS, "20-demo-documents.png"), fullPage: true });

  // Settings: run evaluation as owner A
  await page.goto(`${BASE}/app/settings?tab=ai`);
  await page.getByRole("button", { name: "Run evaluation" }).click();
  await expectText(page, "Deterministic engine F1", "evaluation runs");
  const gdpr = await page.request.get(`${BASE}/api/export`);
  ok("GDPR export", gdpr.status() === 200 && (await gdpr.json()).organisation.name === "Hellas Software");

  // Mobile layout
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mp = await m.newPage();
  await mp.goto(`${BASE}/login`);
  await mp.getByRole("button", { name: "Explore the sample workspace" }).click();
  await mp.waitForURL(`${BASE}/app`);
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok("no horizontal page scroll on mobile dashboard", overflow <= 1, `overflow ${overflow}px`);
  await mp.screenshot({ path: path.join(SHOTS, "21-mobile.png"), fullPage: true });

  ok("no server errors / page errors", errors.length === 0, errors.slice(0, 5).join(" | "));
  await browser.close();
  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
