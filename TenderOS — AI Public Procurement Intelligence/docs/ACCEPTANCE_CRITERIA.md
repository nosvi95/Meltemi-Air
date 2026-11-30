# Acceptance Criteria

Criteria marked 🧪 are covered by automated tests (`npm test` unit, `npm run test:e2e` browser, `npm run test:rls` database).

| Story | Criteria |
|---|---|
| US-01 | Invalid ΑΦΜ (not 9 digits) is rejected with a message, and other inputs are preserved 🧪. Creator becomes Owner. A 14-day Professional trial is created. |
| US-02 | Profile saves; version increments; matching uses the new version on the next view. |
| US-03 | Manually added credential appears as approved and is used in matching/proposals 🧪. |
| US-04 | Files >25 MB, unsupported types, or content not matching the extension are rejected. Extracted items appear as *pending review* with page and excerpt 🧪. |
| US-05 | Pending items never influence matching or drafting until approved. Approving a turnover figure updates the profile turnover and changes the financial criterion 🧪. |
| US-06 | Each filter narrows results. Sample tenders are badged and can be hidden. Keyword search works for Greek and English with accent-insensitivity 🧪. |
| US-07 | Imported tenders are visible only to the importing organisation (code 🧪 and RLS 🧪). The deadline is interpreted as Athens time 🧪. |
| US-08 | ≥15 requirements extracted from the sample PDF, each with page and excerpt found on that page 🧪. Thresholds are parsed (turnover €500,000) 🧪. Wrapped PDF lines are handled 🧪. |
| US-09 | The two different submission deadlines in the sample are flagged with both excerpts 🧪. A participation guarantee (2%) and a performance guarantee (4%) are *not* flagged as a conflict 🧪. |
| US-10 | Answers cite file and page 🧪. Off-topic questions return "could not be verified" 🧪. Retrieval never crosses organisations. |
| US-11 | Score is broken down by eight criteria. A critical gap caps the score at 45 🧪. The disclaimer is always visible 🧪. The summary never says "eligible" 🧪. |
| US-12 | Regenerating never overwrites items edited by people. Items with a found document are "Available", never "Verified" 🧪. |
| US-13 | Verify without an attached document fails 🧪. Non-approver roles cannot verify (code + DB trigger). |
| US-14 | Critical gap → No-Go with a "Blocking" factor 🧪. Override requires a reason of 10+ characters, is shown, and is audited 🧪. |
| US-15 | Draft contains `[[INPUT REQUIRED]]` for missing facts 🧪. The company section uses only the approved profile 🧪. AI drafts flag numbers absent from the facts 🧪 (unit). |
| US-16 | Saving creates a version 🧪. A section with missing inputs cannot be approved 🧪. Comments can be resolved. |
| US-17 | The bid can be approved only when all sections are approved. "Submitted" requires a prior approval and explicit confirmation; TenderOS performs no submission. |
| US-18 | Calendar shows deadlines of tracked tenders, document expiries, tasks and checklist due dates. Reminders are deduplicated. |
| US-19 | Win rate shows "Not enough data" without won/lost outcomes. |
| US-20 | Viewer has no edit controls 🧪 and server actions reject them. Ownership is transferable only by the owner. |
| US-21 | Export returns all org data as JSON without password hashes 🧪. Retention removes logs older than the window. |
| Global | No horizontal scroll at 390 px 🧪. No 5xx errors during the full E2E flow 🧪. Files of another organisation return 404 🧪. |
