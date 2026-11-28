# Devpost submission draft

**Category:** Apps for Specialized Industries · **Bonus prizes:** Best Agents (Rovo), Best Marketplace published app

## Inspiration
I am a civil engineer working with a Revit reinforcement modelling team. Every week our coordination meeting runs on clash screenshots, Excel lists and chat messages, while the rest of the project already lives in Jira. BCF is the open standard every BIM tool speaks, but Jira treats a `.bcfzip` as an opaque attachment. Nobody can answer "which clashes on Level 3 are still open, and who has them?" without opening three tools.

## What it does
- Imports BCF 2.0, 2.1 and 3.0 files from Navisworks, Solibri, BIMcollab or Revit. Every topic becomes a Jira issue with snapshot, viewpoint, IFC elements, comments, status, storey and discipline.
- Syncs revisions: the next round's file shows new, changed and vanished topics, flags fields edited in both Jira and BCF, and applies only the differences.
- Shows BCF context on each issue and a storey × discipline heat map per project.
- Exports back to BCF 2.1 with the original GUIDs, a true round trip (re-importing the export changes nothing).
- A Rovo agent, the BIM Coordination Assistant, answers coordination questions in natural language (English or Turkish) and writes the meeting report to Confluence with a live Jira issue list.

## How I built it
Forge modules: `jira:projectPage`, `jira:issuePanel`, `jira:projectSettingsPage` (Custom UI, React + Atlaskit), `jira:entityProperty` (9 JQL-searchable fields such as `bcfStorey`, `bcfDiscipline`), `rovo:agent` with 5 `action`s, Forge KVS, Jira REST v3 and Confluence REST v2.

- A pure TypeScript BCF library (`bcf-core`) parses archives **in the browser**, so Forge's 25-second and payload limits never matter. Its BCF 2.1 writer follows the XSD element order; tests validate output against the buildingSMART schemas.
- The backend receives small JSON chunks, bulk-creates issues with backoff and `Retry-After` handling, and keeps a GUID ↔ issue map in KVS, so JQL index lag cannot create duplicates.
- Change detection combines a content fingerprint with a 3-way field diff (last synced BCF value, incoming BCF value, current Jira value).
- No egress, no remotes: data stays in Forge storage and Jira entity properties, and `forge eligibility` confirms the app is eligible for Runs on Atlassian.
- 79 automated tests, including end-to-end flows against an in-memory Jira, checks that the agent's actions never invent issues, and a 200-topic stress test (2.1 Jira calls per topic; a re-import with no changes makes 7 calls).

## Challenges
- Forge limits → parse BCF in the browser and drive imports in chunks of five.
- JQL index lag → KVS mapping as the source of truth.
- Tool-specific BCF variants (BOM, 2.0 default viewpoints, 3.0 nesting, lower-case colours) → a tolerant reader that warns instead of failing.
- Forge storage is per installation, so the Rovo agent running from Confluence saw no import history → the latest rounds are mirrored to a Jira project property, and without a project key the agent finds the project from the latest BCF issue.
- Agent answers that sound right but are wrong ("29 new this week" when the round added 4) → actions return explicit "NEW IN THIS ROUND" lines, re-imports with no changes do not count as a round, and the prompt forbids guessing storeys or Confluence spaces.
- Making the round trip idempotent: preserving BCF wording when Jira did not change the meaning, stable GUIDs for Jira-native comments.

## What I learned
- Forge storage belongs to one installation, and Jira and Confluence are separate installations. Data an agent needs from either product has to live where both can read it.
- JQL search is eventually consistent. Identity (which BCF topic is which issue) must never depend on a search result.
- An agent is only as honest as its actions. Returning labelled facts ("NEW IN THIS ROUND: 4") and telling the model to refuse rather than guess removed the wrong-but-plausible answers.
- Read BCF tolerantly, write it strictly: real files vary by tool, but what Clashflow exports is validated against the official XSDs.

## Accomplishments
A real interoperability loop between BIM tools and Jira, a meeting-ready agent, and a demo anyone can run in about a minute without a BIM file.

## What's next
Live sync with BCF API servers (BIMcollab, Trimble Connect), an IFC viewer for viewpoints, and dashboard gadgets.

## Built with (Devpost tags)
forge, forge-custom-ui, forge-kvs, rovo, jira, jira-rest-api, confluence, confluence-rest-api, atlaskit, react, typescript, node.js, vite, zod, vitest, jszip, fast-xml-parser, bcf, buildingsmart, ifc, bim

## Links
- Source (MIT): https://github.com/kaan36875/clashflow
- Testing instructions: `docs/testing.md`
- Marketplace: submitted for approval on 28 Nov 2026 ("Clashflow: BCF coordination for Jira", vendor Kaan Beyazkilic), ticket [ECOHELP-191150](http://go.atlassian.com/marketplace-support/ECOHELP-191150)
- Video: `<YouTube link>`
- Installation link (production, Jira + Confluence): https://developer.atlassian.com/console/install/cf8c1a46-901e-451b-b19c-746e792bf224?signature=AYABeDYHwXoki7RayY2e1%2BPp50IAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBSk5B9mmoDIwcOYzE5UKVUAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGLml17hK97vW1ZCtAIBEIA7KpQtw1PF9OrFISXGKMs%2FJDE7Iyzi6eS4WjrmHL2js00jkkFjSZQP2dY6TlBCtnl09JjYcvkkMsVb5pEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGmHTcMkf9qlaDB2yc35DZ1AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMC4jwQ3jZc1JNv1%2F8AgEQgDt%2Fj0jL2dMcGPzIG2Rik11svwEdX8zAj%2F1EzfRTOSXxIrA6o9et1X7YBB6QT3qr%2B46j1zDIeOA%2Fp25%2FQAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYPGK4o3W%2Bucxd6H%2B8ei3dsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw4EuT4d5nIW9dGPyYCARCAO8pi62HcKC%2FsvYJfeAZeBqjPDs4qvVBSj1hzFXu0YQvabaipKaGGy7acBWqmUF1Xg3GLeFAf9YHJVRWlAgAAAAAMAAAQAAAAAAAAAAAAAAAAANboFPMvNxQ9iJBvR42R4UL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKdprzq1hmlOlO0MXSHIunsu1krs5u7zPYCt%2F68MgTr59jV9gmygruovddlm0CEaC%2BI3bAAe6nyYU%2BY2SRaZzU2rq4%3D&product=jira&product=confluence
