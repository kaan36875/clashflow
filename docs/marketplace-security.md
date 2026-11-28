# Marketplace Privacy & Security answers (Clashflow)

Facts to copy into the Marketplace **Privacy & Security** tab and the **Security Questionnaire** (Forge tab) for ticket ECOHELP-191150. Everything below is checked against the code in this repository.

## Architecture
- Atlassian Forge app (Custom UI + Forge functions), runtime nodejs24.x. No Connect modules, no remotes, no `permissions.external` (no egress), no web triggers, no providers.
- `forge eligibility -e production`: eligible for Runs on Atlassian.
- BCF files are parsed **in the user's browser** inside the Forge Custom UI iframe; the file itself is never uploaded to a server we run (we run none).

## Data the app stores
| Data | Where | Why |
|---|---|---|
| BCF topic metadata (title, status, priority, labels, storey, discipline, dates, IFC element GUIDs/types, camera, history, author/assignee **e-mail addresses** from the BCF file) | Jira issue properties `bcf`, `bcf-comments` | Show BCF context on the issue, detect changes between rounds, export back to BCF |
| Issues, comments, snapshot and viewpoint attachments | Jira (created through the Jira REST API) | The core function: BCF topics become Jira issues |
| Topic GUID → issue mapping, import history, project settings (incl. optional e-mail → Jira accountId map entered by an admin), snapshot thumbnails (≤ 28 KB) | Forge storage (KVS), Atlassian-hosted | Idempotent imports, history, configuration |
| Temporary lookup cache (issue type, priorities, e-mail → accountId) | Forge storage, key deleted when the import finishes | Fewer API calls during one import |
| Summary of the last 5 import rounds | Jira project property `clashflow-rounds` | Rovo agent can read rounds from any installation |
| Coordination report pages | Confluence (only when a user asks) | Meeting report |

Personal data: e-mail addresses that appear in BCF files and Atlassian accountIds. No passwords, no payment data, no special-category data. **Stores personal data: Yes.**

## Data location, residency, transfer
- All data is stored in the customer's Atlassian site: Jira/Confluence entities and Forge hosted storage. Data residency follows the host product (Forge hosted storage + entity properties; Runs on Atlassian eligible).
- No data leaves Atlassian. No third parties, sub-processors, analytics, tracking or cookies of our own.
- The developer has **no access** to customer data (no remote backend, no admin access to customer sites).

## Access and authentication
- All Jira/Confluence calls go through Forge (`api.asUser()`), so users only see and change what their own Jira/Confluence permissions allow.
- One write uses `api.asApp()`: the `clashflow-rounds` project property (import round summary), so the agent can read it from the Confluence installation. Before it, the app checks with `GET /rest/api/3/mypermissions` (as the user) that the user has `BROWSE_PROJECTS` and `EDIT_ISSUES` in that project; otherwise nothing is written (`tests/permissions.test.ts`).
- Scopes: `read:jira-work`, `write:jira-work` (issues, comments, attachments, properties); `read:jira-user` (match BCF e-mails to Jira users); `storage:app` (Forge storage); `read:space:confluence`, `read:page:confluence`, `write:page:confluence` (find the space and create the report page). No admin scopes.
- Input validation with zod on every resolver call (Rovo action inputs are checked and treated as plain strings); ZIP bomb guard and size limits on BCF parsing; XML parsed without external entity resolution (fast-xml-parser).

## Encryption, logging, retention, deletion
- Encryption in transit and at rest: provided by the Atlassian platform (Forge storage, Jira, Confluence); the app adds no other store.
- Logging: Forge platform logs only. On failures the app logs the error type, HTTP status and API path (`src/log.ts`); error messages, response bodies, file contents and personal data are never logged. Logs are retained by Atlassian per Forge policy.
- Retention: data stays while the issues/pages exist and the app is installed. Uninstalling removes Forge storage per Atlassian policy; issues, comments, attachments, properties and pages remain the customer's and can be deleted in Jira/Confluence.
- Deletion requests: customers delete issues/pages themselves; Forge storage is removed on uninstall. Contact for requests: kaanbeyazkilic@gmail.com.

## Security process
- Single developer; code on GitHub (https://github.com/kaan36875/clashflow), 78 automated tests, TypeScript strict, dependencies pinned via lockfiles.
- Vulnerability reports and security contact: kaanbeyazkilic@gmail.com. Fixes are deployed through `forge deploy`; no customer action needed.
- No secrets or credentials stored by the app.

## Links
- Privacy policy: https://github.com/kaan36875/clashflow/blob/main/docs/privacy.md
- EULA: https://github.com/kaan36875/clashflow/blob/main/docs/eula.md
- Documentation: https://github.com/kaan36875/clashflow#readme
