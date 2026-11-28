# Marketplace listing (draft)

Copy these fields into the Marketplace listing form (Developer Console → Distribution → Marketplace). Free app, Jira Cloud (Confluence used for reports).

**App name:** Clashflow: BCF coordination for Jira

**Tagline (≤ 80 chars):** Turn BIM clash reports (BCF) into Jira issues and run coordination rounds.

**Category:** Project management · Industry: Architecture, engineering & construction

## Highlights (3)
1. **Import BCF from any BIM tool.** Navisworks, Solibri, BIMcollab and Revit clash reports (BCF 2.0, 2.1, 3.0) become Jira issues with snapshot, camera, IFC elements, storey and discipline. Files are read in the browser.
2. **Coordination rounds, not duplicates.** Import next week's file: Clashflow shows what is new, changed, resolved or gone, and updates the same issues. Export back to BCF 2.1 for the modelling tools.
3. **Meeting-ready with Rovo.** Ask "which clashes on Level 3 are still open?" or "what changed since last round?" in any language, and create the coordination meeting report in Confluence.

## Description
BIM coordination runs on clash reports, but the follow-up happens in screenshots, Excel sheets and e-mail threads. BCF (BIM Collaboration Format) is the open buildingSMART standard for these issues; Jira does not understand it. Clashflow does.

- Import .bcf / .bcfzip files with a preview: storey and discipline are derived from the IFC elements, statuses, priorities and people are mapped to Jira.
- Each issue gets a BCF Topic panel: snapshot, viewpoint camera, element types and copyable IFC GUIDs, revision history.
- Re-import the next round: 3-way field comparison, conflicts are shown (Jira wins unless you choose otherwise), topics missing from the file can be closed.
- Project overview: open, new, resolved and overdue counts and a storey × discipline matrix that opens the matching issues.
- Export to BCF 2.1 (validated against the buildingSMART schema). Round trip is idempotent.
- BIM Coordination Assistant (Rovo agent) and one-click Confluence meeting report.
- Search with JQL: `issue.property[bcf].storey = "Level 3"`.

Runs entirely on Atlassian: no external servers, no egress, data stays in your site.

## Screenshots
In `docs/screenshots/` (1532×784, production app on a fresh site, 28 Nov 2026):
1. `1-import-preview.jpg` – import preview of demo round 1: storey, discipline, snapshots.
2. `2-round2-diff.jpg` – round 2: 4 new, 9 changed (status changes, new comments), 15 unchanged, 1 not in file.
3. `3-overview.jpg` – overview: counts and storey × discipline matrix.
4. `4-issue-panel.jpg` – issue view with the BCF Topic panel.
5. `5-confluence-report.jpg` – coordination meeting report in Confluence.

Missing: a Rovo agent answer (the production site has no Rovo). Take it on a Rovo site if the listing needs it.

## Links
- Privacy policy: https://clashflow-demo.atlassian.net/wiki/spaces/CLASHFLOW/pages/622593/Clashflow+privacy+policy (Confluence copy of `docs/privacy.md`; must be publicly readable)
- EULA: https://clashflow-demo.atlassian.net/wiki/spaces/CLASHFLOW/pages/655361/Clashflow+end+user+license+agreement (Confluence copy of `docs/eula.md`; must be publicly readable)
- Support: kaanbeyazkilic@gmail.com
- Vendor: Kaan Beyazkılıç
- Documentation: README / `docs/testing.md`

## Runs on Atlassian
Manifest has no `permissions.external`, remotes, Connect modules, providers or web triggers; data is in Forge storage and Jira entity properties. The badge is applied automatically to eligible apps. `forge eligibility -e development` (app 2.7.0, 28 Nov 2026): eligible. Re-check with `forge eligibility -e production` after the production deploy.
