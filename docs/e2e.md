# Manual end-to-end checklist

Run on the Rovo demo site and on a plain site without Rovo. Mark ✅ / ❌ with notes.

| # | Step | Expected | Demo site | Plain site |
|---|---|---|---|---|
| 1 | Open project page in an empty project | Onboarding with 3 steps | | |
| 2 | Load demo project → preview | 25 new; storeys Basement…Roof; disciplines incl. "Structural × MEP"; thumbnails | | |
| 3 | Import | 25 issues, 19 To Do / 4 In Progress / 2 Done; snapshots and `.bcfv` attached; < 60 s | | |
| 4 | Re-import round 1 | 0 new, 0 changed, 25 unchanged; no Jira writes | | |
| 5 | Issue panel | Snapshot (thumbnail then full image), lozenges, elements, camera, history; dark theme OK | | |
| 6 | JQL `bcfStorey = "Level 3"` / `bcfDiscipline = "Structural × MEP"` | Correct issues | | |
| 7 | Import round 2 | 4 new, 9 changed, 15 unchanged, 1 not in file; History tab shows the round | | |
| 8 | Edit a summary in Jira, change the same title in BCF, re-import | Conflict shown, Jira kept unless ticked | | |
| 9 | Export all → re-import the export | 0 new, 0 changed | | |
| 10 | Open the export in BIMcollab Zoom | Topics, statuses, comments, snapshots, cameras | | |
| 11 | Generate coordination report | Confluence page with tables + live Jira list | | |
| 12 | Rovo agent: 6 scenarios in `agent-tests.md` | Correct, cites keys, no invented data | | n/a |
| 13 | Settings: map an e-mail to a user, import | Assignee set | | |
| 14 | Bad files: `fixtures/bcf/synthetic/corrupt.bcfzip`, `not-bcf.zip` | Human-readable error | | |
| 15 | Stress: `fixtures/bcf/synthetic/stress-200.bcfzip` | Completes; record the duration | | |
| 16 | Diagnostics tab: A, A2, B, C, D | Results recorded in `spikes.md` | | |
| 17 | Keyboard only: tabs, drop zone (Enter), checkboxes, buttons | Usable | | |
