# Testing instructions for judges

No files are needed: the app ships with a synthetic demo project (a fictional hospital, two coordination rounds one week apart).

1. Install the app with the installation link: [install Clashflow](https://developer.atlassian.com/console/install/cf8c1a46-901e-451b-b19c-746e792bf224?signature=AYABeDYHwXoki7RayY2e1%2BPp50IAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBSk5B9mmoDIwcOYzE5UKVUAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDGLml17hK97vW1ZCtAIBEIA7KpQtw1PF9OrFISXGKMs%2FJDE7Iyzi6eS4WjrmHL2js00jkkFjSZQP2dY6TlBCtnl09JjYcvkkMsVb5pEAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgGmHTcMkf9qlaDB2yc35DZ1AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMC4jwQ3jZc1JNv1%2F8AgEQgDt%2Fj0jL2dMcGPzIG2Rik11svwEdX8zAj%2F1EzfRTOSXxIrA6o9et1X7YBB6QT3qr%2B46j1zDIeOA%2Fp25%2FQAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYPGK4o3W%2Bucxd6H%2B8ei3dsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw4EuT4d5nIW9dGPyYCARCAO8pi62HcKC%2FsvYJfeAZeBqjPDs4qvVBSj1hzFXu0YQvabaipKaGGy7acBWqmUF1Xg3GLeFAf9YHJVRWlAgAAAAAMAAAQAAAAAAAAAAAAAAAAANboFPMvNxQ9iJBvR42R4UL%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKdprzq1hmlOlO0MXSHIunsu1krs5u7zPYCt%2F68MgTr59jV9gmygruovddlm0CEaC%2BI3bAAe6nyYU%2BY2SRaZzU2rq4%3D&product=jira&product=confluence) (Jira and Confluence; site admin needed).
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
