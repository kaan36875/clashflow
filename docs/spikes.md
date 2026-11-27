# Phase 0 spikes

The spikes are built into the app: **BCF Coordination → Diagnostics**. Run them on the Rovo demo site and on the plain (no Rovo) site and record the results here.

| Spike | What it checks | How the app copes | Result (demo site) | Result (plain site) |
|---|---|---|---|---|
| A · Browser upload | 300 KB noisy PNG uploaded with `requestJira` + `FormData`, downloaded, SHA-256 compared | Primary upload path | _pending_ | _pending_ |
| A2 · Backend upload | base64 → resolver → hand-built multipart → download → compare | Automatic fallback when A fails (images > 350 KB are downscaled to JPEG) | _pending_ | _pending_ |
| B · ZIP + download | JSZip writes a `.bcfzip`, re-reads it, downloads it as a Blob | Export depends on it (`allow-downloads` sandbox flag) | _pending_ | _pending_ |
| C · Show attachment | `/rest/api/3/attachment/content/{id}?redirect=false` → blob URL → `<img>` | If it fails, the issue panel keeps the KVS thumbnail | _pending_ | _pending_ |
| D · Rovo | `rovo.isEnabled()` and `rovo.open()` for the agent | Without Rovo the "Ask the coordination assistant" button is hidden; the report button still works | _pending_ | _pending_ |

Also note here:
- `forge deploy -e production` with `rovo:mcp` added (see decisions #18): _pending_
- Confluence Jira-issues macro renders without `serverId`: _pending_
- JQL `bcfDiscipline ~ "MEP"` on a string alias: _pending_ (the app itself only uses `=`)

## Verified offline (Nov 27, 2026)
- `manifest.yml` passes the Forge CLI's own manifest validator (`@forge/manifest` 13.9.1, full validation).
- Backend bundles with webpack + ts-loader using the app's tsconfig (same loader setup as `@forge/bundler`): no errors, 708 KB.
- BCF 2.1 output validates against the buildingSMART XSDs (`xmllint-wasm`, part of `npm test`).
