# Phase 0 spikes

The spikes are built into the app: **BCF Coordination → Diagnostics**. Run them on the Rovo demo site and on the plain (no Rovo) site and record the results here.

| Spike | What it checks | How the app copes | Result (clashflow-demo, Nov 27 2026, no Rovo) | Result (Rovo site) |
|---|---|---|---|---|
| A · Browser upload | 300 KB noisy PNG uploaded with `requestJira` + `FormData`, downloaded, SHA-256 compared | Primary upload path | ✅ pass – 385 861 bytes up and down, SHA-256 identical | _pending_ |
| A2 · Backend upload | base64 → resolver → hand-built multipart → download → compare | Automatic fallback when A fails (images > 350 KB are downscaled to JPEG) | ✅ pass – identical after backend multipart upload | _pending_ |
| B · ZIP + download | JSZip writes a `.bcfzip`, re-reads it, downloads it as a Blob | Export depends on it (`allow-downloads` sandbox flag) | ✅ pass – zip written, re-read and downloaded | _pending_ |
| C · Show attachment | `/rest/api/3/attachment/content/{id}?redirect=false` → blob URL → `<img>` | If it fails, the issue panel keeps the KVS thumbnail | ✅ pass – 4 378-byte snapshot shown via blob URL | _pending_ |
| D · Rovo | `rovo.isEnabled()` and `rovo.open()` for the agent | Without Rovo the "Ask the coordination assistant" button is hidden; the report button still works | ❌ Rovo not enabled on this site (expected on a free site) | _pending_ |

Also note here:
- `forge deploy -e production` with `rovo:mcp` added (see decisions #18): _pending_
- Confluence Jira-issues macro renders without `serverId`: ✅ yes (clashflow-demo, Nov 27 2026: live list of 22 open issues)
- JQL `bcfDiscipline ~ "MEP"` on a string alias: _pending_ (the app itself only uses `=`)

## Verified offline (Nov 27, 2026)
- `manifest.yml` passes the Forge CLI's own manifest validator (`@forge/manifest` 13.9.1, full validation).
- Backend bundles with webpack + ts-loader using the app's tsconfig (same loader setup as `@forge/bundler`): no errors, 708 KB.
- BCF 2.1 output validates against the buildingSMART XSDs (`xmllint-wasm`, part of `npm test`).

## Verified on clashflow-demo.atlassian.net (Nov 27, 2026, development environment)
- Demo round 1 import: 25 issues with description, snapshot and .bcfv attachments, due dates, priorities and labels.
- Matrix cell → JQL on `issue.property[bcf].storey` / `discipline` returns the expected 4 issues (Level 3, Structural × MEP).
- Demo round 2 import works.
- Upload path chosen: **browser (A)**; backend fallback (A2) also works.
