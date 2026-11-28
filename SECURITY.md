# Security policy

## Reporting a vulnerability
E-mail **kaanbeyazkilic@gmail.com** with a description, steps to reproduce and the affected version. Please do not open a public GitHub issue for security problems. You will get a reply within 3 business days; confirmed issues are fixed and deployed with `forge deploy` (customers need no action).

## How Clashflow handles data
- Atlassian Forge app with no egress, no remote backend and no external storage (Runs on Atlassian eligible).
- BCF files are parsed in the user's browser; data is stored only in the customer's Atlassian site (Jira issues, comments, attachments, entity properties, Forge hosted storage, Confluence pages on request).
- Requests run as the user (`asUser`), so Jira and Confluence permissions apply. The developer has no access to customer data.
- No passwords, API tokens or other secrets are requested or stored.

Details: [docs/marketplace-security.md](docs/marketplace-security.md) · Privacy policy: [docs/privacy.md](docs/privacy.md)
