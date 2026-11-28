# Testing instructions for judges

No files are needed: the app ships with a synthetic demo project (a fictional hospital, two coordination rounds one week apart).

1. Install the app with the installation link: <installation link>.
2. Open any Jira space (a new **Kanban** or **Scrum** space works best). If **BCF Coordination** is not in the space's tabs, click **+** at the end of the tabs → **Apps → BCF Coordination → Add to navigation**.
3. Click **Load demo project** → check the preview (storey, discipline, snapshots) → **Import 25 topics**. Takes about a minute (56 s on a fresh site, snapshots included).
4. **Overview**: open / new / resolved / overdue counts and the storey × discipline matrix. Click a cell to open the matching issues in Jira.
5. Open one of the new issues and click the **Apps** icon under the title → **BCF Topic**. The panel shows the snapshot, element types, camera, copyable IFC GUIDs and revision history.
6. Back on the project page: **Import → Load demo round 2** → the preview shows 4 new, 9 changed (6 resolved, 3 new comments) and 1 topic not in the file. Tick it to close it, then import. The **History** tab shows both rounds.
7. **Export → Export .bcfzip** downloads a BCF 2.1 file. Re-importing it shows 0 new and 0 changed (idempotent round trip). You can open it in BIMcollab Zoom (free).
8. **Generate coordination report** (Overview) → enter a Confluence space key → opens a meeting report page.
9. If your site has Rovo: open Rovo chat → **BIM Coordination Assistant** →
   - "Which clashes on Level 3 are still open?"
   - "Level 3'teki yapı-MEP çakışmalarından kimin üstünde kaç tane var?" (Turkish; storey wording like "3. kat" or "L03" also works)
   - "What changed since the last coordination round?" / "What's new this week?"
   - "Write this week's coordination meeting report in space <KEY>"

Project settings → **Clashflow (BCF)** maps BCF statuses, priorities and e-mail addresses to Jira.
