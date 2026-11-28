# Security policy

## Reporting a vulnerability
E-mail **kaanbeyazkilic@gmail.com** with a description, steps to reproduce and the affected version. Please do not open a public GitHub issue for security problems. You will get a reply within 3 business days; confirmed issues are fixed and deployed with `forge deploy` (customers need no action).

## Incident response
Follows Atlassian's [app security incident guidelines](https://developer.atlassian.com/platform/marketplace/app-security-incident-management-guidelines/).
1. **Triage** (same day): confirm the report, assess severity (CVSS) and which data or sites are affected.
2. **Contain**: deploy a fix or disable the affected feature with `forge deploy`; Forge apps have no servers or credentials of their own to rotate.
3. **Notify**: tell Atlassian through the Marketplace security ticket and affected customers using Atlassian's vulnerability notification template, within the timelines of the [security bug fix policy](https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/).
4. **Review**: record the cause and the fix in `docs/decisions.md`, add a regression test.

## Dependencies
`npm audit` runs before releases. Known findings are tracked here: `glob` / `minimatch` (moderate, ReDoS/traversal) come only through `@forge/manifest` inside Atlassian's own `@forge/api` and `@forge/bridge` (already the latest versions) and receive no untrusted patterns from the app. `prosemirror-view` is pinned to a patched version via npm `overrides`.

## How Clashflow handles data
- Atlassian Forge app with no egress, no remote backend and no external storage (Runs on Atlassian eligible).
- BCF files are parsed in the user's browser; data is stored only in the customer's Atlassian site (Jira issues, comments, attachments, entity properties, Forge hosted storage, Confluence pages on request).
- Requests run as the user (`asUser`), so Jira and Confluence permissions apply. The developer has no access to customer data.
- No passwords, API tokens or other secrets are requested or stored.

Details: [docs/marketplace-security.md](docs/marketplace-security.md) · Privacy policy: [docs/privacy.md](docs/privacy.md)
