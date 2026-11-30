// Renders the fictional sample tender into a real multi-page PDF (one page per section) using Chromium.
const { chromium } = require("playwright");
const { readFileSync, writeFileSync } = require("node:fs");
const src = readFileSync("src/lib/seed/sample-document.ts", "utf8");
const pages = [...src.matchAll(/`([\s\S]*?)`/g)].map((m) => m[1]);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const html = `<html><head><meta charset="utf-8"><style>body{font-family:'DejaVu Sans',Arial,sans-serif;font-size:12px;line-height:1.6;margin:40px}.p{page-break-after:always;white-space:pre-wrap}</style></head><body>${pages.map((p) => `<div class="p">${esc(p)}</div>`).join("")}</body></html>`;
(async () => { const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
const pdf = await page.pdf({ format: "A4" });
writeFileSync("samples/SAMPLE_Diakiryxi_Psifiakes_Ypiresies.pdf", pdf);
await browser.close();
console.log("pages:", pages.length, "bytes:", pdf.length); })();
