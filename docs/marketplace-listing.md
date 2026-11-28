# Marketplace listing

**Status (28 Nov 2026):** submitted, pending Atlassian approval. Vendor: Kaan Beyazkilic. App: Forge app `b78764d9-…` (branch `marketplace`), version 2.0.0, Jira Cloud + Confluence Cloud, Commercial – no charge. Approval ticket: [ECOHELP-191150](http://go.atlassian.com/marketplace-support/ECOHELP-191150) (review usually starts within 5–10 business days).


Copy these fields into the Marketplace listing form (Developer Console → Distribution → Marketplace). Free app, Jira Cloud (Confluence used for reports).

**App name (≤ 60):** Clashflow: BCF coordination for Jira

**Tagline (≤ 130):** Turn BIM clash reports (BCF) into Jira issues, track every coordination round and send decisions back to your BIM tools.

**Category:** Project management · Industry: Architecture, engineering & construction · Price: Free

## Highlights (3 required: title ≤ 50, summary ≤ 220, screenshot 1840×900, crop 580×330)
1. **Title:** Import BCF from any BIM tool
   **Summary:** Navisworks, Solibri, BIMcollab and Revit clash reports (BCF 2.0, 2.1, 3.0) become Jira issues with snapshot, camera, IFC elements, storey and discipline. Files are read in your browser.
   **Images:** `docs/marketplace/1-import-preview-1840x900.png`, `highlight-1-import-580x330.png`
2. **Title:** Coordination rounds, not duplicates
   **Summary:** Import next week's file and see what is new, changed, resolved or gone. Clashflow updates the same issues, flags conflicting edits and can close topics that left the file.
   **Images:** `2-round2-diff-1840x900.png`, `highlight-2-rounds-580x330.png`
3. **Title:** BCF context on every issue
   **Summary:** The BCF Topic panel shows the snapshot, element types, copyable IFC GUIDs, camera and revision history. Export back to BCF 2.1 with original GUIDs; Rovo agent and Confluence report included.
   **Images:** `4-issue-panel-1840x900.png`, `highlight-3-panel-580x330.png`

Extra screenshots (with captions ≤ 220): `3-overview-1840x900.png` – "Open issues by storey and discipline, with new, resolved and overdue counts."; `5-confluence-report-1840x900.png` – "One-click coordination meeting report in Confluence."

**Logo:** `docs/marketplace/logo-144.png` (transparent) or `logo-144-chiclet.png` · **Banner:** `banner-1120x548.png`

**Release summary (≤ 80):** First release: BCF import, revision sync, export, Rovo agent, Confluence report

## More details (≤ 1000)
BIM coordination runs on clash reports, but follow-up happens in screenshots, spreadsheets and e-mail. BCF (BIM Collaboration Format) is the open buildingSMART standard for these issues; Clashflow makes Jira understand it.

- Import .bcf / .bcfzip with a preview; storey and discipline come from the IFC elements.
- Map BCF statuses, priorities and people to Jira in the project settings.
- Re-import the next round: new, changed, resolved and missing topics, with conflict handling.
- Project overview with a storey × discipline matrix; JQL search such as issue.property[bcf].storey = "Level 3".
- Export to BCF 2.1, validated against the buildingSMART schema.
- BIM Coordination Assistant for Rovo and a Confluence meeting report.

Runs on Atlassian: no external servers, no egress; data stays in your site.

## Privacy & security tab
- Scopes: `read:jira-work`, `write:jira-work` (create and update BCF issues, comments, attachments, properties); `read:jira-user` (map BCF e-mail addresses to Jira users); `storage:app` (topic mapping, import history, settings); `read:space:confluence`, `read:page:confluence`, `write:page:confluence` (coordination report pages).
- Remote hosts: none. Personal data: assignee e-mail addresses and Jira account ids, processed inside the customer's site only.

## Screenshots
In `docs/screenshots/` (1532×784, production app on a fresh site, 28 Nov 2026):
1. `1-import-preview.jpg` – import preview of demo round 1: storey, discipline, snapshots.
2. `2-round2-diff.jpg` – round 2: 4 new, 9 changed (status changes, new comments), 15 unchanged, 1 not in file.
3. `3-overview.jpg` – overview: counts and storey × discipline matrix.
4. `4-issue-panel.jpg` – issue view with the BCF Topic panel.
5. `5-confluence-report.jpg` – coordination meeting report in Confluence.

Missing: a Rovo agent answer (the production site has no Rovo). Take it on a Rovo site if the listing needs it.

## Links
- Privacy policy: https://github.com/kaan36875/clashflow/blob/main/docs/privacy.md
- EULA: https://github.com/kaan36875/clashflow/blob/main/docs/eula.md
- Support: kaanbeyazkilic@gmail.com
- Vendor: Kaan Beyazkılıç
- Documentation: README / `docs/testing.md`

## Runs on Atlassian
Manifest has no `permissions.external`, remotes, Connect modules, providers or web triggers; data is in Forge storage and Jira entity properties. The badge is applied automatically to eligible apps. `forge eligibility -e development` (app 2.7.0, 28 Nov 2026): eligible. Re-check with `forge eligibility -e production` after the production deploy.
