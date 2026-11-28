# Clashflow: BCF coordination for Jira

Clashflow brings **BCF (BIM Collaboration Format)**, the open buildingSMART standard for model issues, into Jira as a first-class concept.

- **Import:** upload a `.bcf` / `.bcfzip` from Navisworks, Solibri, BIMcollab or Revit. Every topic becomes a Jira issue with its snapshot, viewpoint, IFC elements, comments, status, storey and discipline.
- **Revision sync:** next week's file does not create duplicates. Clashflow shows what is new, changed or gone, flags fields that were edited in both Jira and BCF, and applies only the differences.
- **Issue panel:** snapshot, viewpoint strip, element types, camera, copyable IFC GUIDs and revision history on every issue.
- **Export (round trip):** Jira status, comments and assignees go back out as **BCF 2.1** with the original GUIDs, so the modelling tools update their existing issues. Issues created in Jira become new topics. Re-importing the export changes nothing.
- **Rovo agent, "BIM Coordination Assistant":** "Which clashes on Level 3 are still open?", "What changed since the last round?", "Write this week's coordination meeting report" (Confluence page with a live Jira issue list).
- **Runs on Atlassian:** no egress. BCF files are parsed in the browser; only small JSON reaches the Forge backend, and data never leaves Atlassian.

Built for **Codegeist 2026** (Apps for Specialized Industries).

## Architecture

```
Browser (Custom UI, React + Atlaskit)            Forge backend (Node 24)
  .bcfzip ─▶ bcf-core (parse, tolerant) ─┐        resolver: planImport · applyTopics · finishImport
  element index (optional) ─▶ enrich ────┤ invoke  · getOverview · getExportData · createReport · …
  plan → preview → apply in ≤5 chunks ───┴──────▶ Jira REST v3 (bulk create, transitions, properties)
  attachments: FormData (fallback: backend)        Forge KVS: GUID ↔ issue map, rounds, settings, thumbnails
  export: getExportData → bcf-core write → Blob    Rovo actions ─▶ Jira + Confluence REST v2
```

| Folder | What |
|---|---|
| `shared/bcf-core` | Pure TypeScript BCF 2.0/2.1/3.0 reader and XSD-ordered BCF 2.1 writer (browser and Node) |
| `shared/domain` | Enrichment, fingerprints, 3-way diff, zod payload guards, ADF helpers, shared contract |
| `src` | Forge functions: resolver, Rovo actions, Jira client with backoff, importer, exporter, Confluence report |
| `static` | Three Custom UI apps (project page, issue panel, project settings) built with Vite |
| `resource/agent/prompt.txt` | Rovo agent prompt |
| `tools` | Demo data generator (`make-demo-bcf.ts`) and IFC → element index (`ifc-index.py`) |
| `demo` | Synthetic demo project: two coordination rounds and an element index |
| `fixtures` | buildingSMART BCF test cases, BCF 2.1 XSDs, synthetic edge cases |
| `tests` | 75 tests: parser, writer + XSD validation, fake-Jira end-to-end flows, Rovo actions |

## Develop

Requirements: Node.js **24.22.1 or later** (the Forge CLI refuses older versions), npm, a Jira Cloud site.

```bash
npm install
npm --prefix static install
npm test                 # unit + integration tests (includes XSD validation)
npm run typecheck
npm run build:ui         # builds static/dist/{project-page,issue-panel,settings}
npm run demo             # regenerates demo/ and fixtures/bcf/synthetic (already committed)
```

## Deploy

```bash
npm install -g @forge/cli@latest
forge login
forge register           # creates your app and writes its id into manifest.yml
npm run build:ui
forge lint
forge deploy
forge install --site <your-site>.atlassian.net --product jira
```

If creating the Confluence report returns a permission error, also install the app for Confluence on the same site:
`forge install --site <your-site>.atlassian.net --product confluence`.

Rovo is not enabled on every free developer site. For the agent, create a developer site with Rovo, see
[the Codegeist thread](https://community.developer.atlassian.com/t/rovo-chat-agents-not-available-on-free-developer-site-for-codegeist-2026/103526).
Everything except the agent chat works without Rovo; the report is also available as a button.

## Try it

1. Open a Jira project → **BCF Coordination** in the project sidebar.
2. Click **Load demo project** (25 clashes of a fictional hospital). Preview → **Import**.
3. Open an issue: the **BCF Topic** panel shows the snapshot, elements, camera and history.
4. **Import → Load demo round 2**: 4 new, 6 resolved, 3 with new comments, 1 dropped from the file. See the **History** tab.
5. **Export** → `.bcfzip` (BCF 2.1). Open it in BIMcollab Zoom or re-import it: nothing changes.
6. In Rovo chat, pick **BIM Coordination Assistant** and ask "Which clashes on Level 3 are still open?".

JQL works too: `bcfStorey = "Level 3" AND bcfDiscipline = "Structural × MEP" AND statusCategory != Done`.

## Data and privacy

No external services and no egress. Topic metadata is stored as Jira issue properties, mappings and import history in Forge storage, and files as Jira attachments. See [docs/privacy.md](docs/privacy.md).

Demo data is synthetic. BCF test cases in `fixtures/bcf/buildingsmart` and the XSDs in `fixtures/xsd` are unmodified copies from [buildingSMART/BCF-XML](https://github.com/buildingSMART/BCF-XML), © buildingSMART International, CC BY-ND 4.0 (see `fixtures/NOTICE-buildingSMART.md`).

## License

MIT, see [LICENSE](LICENSE). Third-party fixtures keep their own licence (see above).
