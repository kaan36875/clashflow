# Demo video script (target 3:30, hard limit < 5:00)

Synthetic data only (fictional "Harbor View Medical Center"). No real projects, customers or people. AI voice-over (texts in `docs/video/narration-N.txt`) and royalty-free background music only; raw recordings go to `video-src/` (git-ignored). Upload to YouTube as **Public** (or Unlisted only if the rules allow; Codegeist requires "publicly visible").

## Setup before recording
- Site with **Rovo**: one-atlas-terk.atlassian.net. Install the **production** app there (`forge install -e production -s one-atlas-terk.atlassian.net -p Jira`, then `-p Confluence`) and uninstall the development one, so the tab shows "BCF Coordination" without "Dev".
- New Kanban space **Harbor View Medical Center**, key **HVMC**; add the app tab (**+ → Apps → BCF Coordination → Add to navigation**). Confluence space **COORD** exists.
- Chrome: one window, 1920×1080 if possible, zoom 100 %, bookmarks bar hidden, no other tabs, notifications off. Jira language English.
- Record each scene separately (Win + Alt + R with Xbox Game Bar, or OBS). Short silent pauses between actions make editing easier.
- Takes ~5 min of real time for imports; we cut the waiting in editing.

## Scenes

| # | Time | On screen (what to click) | Voice-over |
|---|---|---|---|
| 1 | 0:00–0:25 | Title card (generated): "Clashflow – BCF coordination for Jira". Then card with three pains: clash screenshots in slides · Excel lists · "who has this clash?" | "Every week, BIM coordinators run clash detection and export the results as BCF, the open buildingSMART standard. But Jira, where the rest of the project lives, treats a BCF file as just another attachment. So coordination meetings run on screenshots and spreadsheets." |
| 2 | 0:25–0:45 | HVMC → **BCF Coordination** tab: onboarding cards (What is BCF / Try the demo / Import your own) | "Clashflow makes BCF a first-class citizen in Jira. You can import your own file from Navisworks, Solibri, BIMcollab or Revit, or try the demo project." |
| 3 | 0:45–1:15 | **Load demo project** → preview: 25 new topics with snapshots, storey and discipline; hover the "assignees are not Jira users" notice → **Import 25 topics** → progress bar (cut) → result "25 created… Took 56 s" | "The file is parsed right in the browser. Every topic gets its storey and discipline from the IFC elements, and the preview shows exactly what will happen before anything is created. Import, and each clash becomes a Jira issue with its snapshot, viewpoint, comments, status and due date." |
| 4 | 1:15–1:40 | Open **HVMC-1** → Apps icon under the title → **BCF Topic**: snapshot, chips (Clash / Open / Level 3 / Structural × MEP), elements, **Copy GUIDs**, camera, revision history | "On every issue, the BCF Topic panel shows the snapshot, the elements involved with their IFC GUIDs, the camera, and the full revision history." |
| 5 | 1:40–2:20 | Back to the app → **Import → Load demo round 2** → stat cards 4 new / 9 changed / 15 unchanged / 1 not in file → **Changed** tab (status Open → Resolved, + new comment) → **Not in file** tab: tick HVMC-23 → **Import 13 topics and close 1** → result → **Overview**: counts and storey × discipline matrix, click the Level 3 × Structural × MEP cell (opens the issues in Jira) | "A week later, the next clash run arrives. Clashflow doesn't create duplicates. It compares the file with Jira: four new clashes, nine changed, five of them resolved, and one that disappeared from the model, which we can close. If someone changed a field in Jira and in BCF, it asks before overwriting. The overview shows open issues by storey and discipline; one click opens them in Jira." |
| 6 | 2:20–3:05 | Rovo chat → **BIM Coordination Assistant**: (a) "What's new this week?" → 4 new, 5 resolved with keys · (b) "Level 3'teki yapı-MEP çakışmalarından kimin üstünde kaç tane var?" → Turkish answer · (c) "Create this week's coordination report in space COORD" → link → Confluence page opens | "And in the meeting, just ask. The BIM Coordination Assistant answers from real issue data, cites the issue keys, and never makes up numbers. It even understands Turkish storey and discipline names. Finally: create this week's report. The agent writes the coordination meeting page to Confluence, with a live list of open issues." |
| 7 | 3:05–3:20 | **Export → Export .bcfzip** → file downloads → (optional: open it in BIMcollab Zoom) → Import the exported file → preview shows 0 new, 0 changed | "Decisions go back to the modelling tools as BCF 2.1, with the original GUIDs. Re-importing the export changes nothing: a true round trip." |
| 8 | 3:20–3:35 | Closing card (generated): Forge modules · parsed in the browser · no egress, Runs on Atlassian · open source (MIT) · github.com/kaan36875/clashflow | "Clashflow is built entirely on Forge and runs on Atlassian: no external servers, and no data leaves your site. Clashflow – BIM coordination, tracked in Jira." |

Total voice-over ≈ 430 words ≈ 3:20 at a calm pace.

## Editing
- Cut waiting time (progress bars) to 1–2 seconds.
- Zoom into small UI (panel chips, Rovo answers) where needed.
- Captions optional; the voice-over above can be pasted as YouTube subtitles.
