# Rovo agent test scenarios

Run in Rovo chat with **BIM Coordination Assistant** after importing demo rounds 1 and 2. Paste the answers below and mark pass/fail. Automated checks of the underlying actions live in `tests/actions.test.ts`.

| # | Prompt | Expected behaviour | Result |
|---|---|---|---|
| 1 | Which clashes on Level 3 are still open? | `search-bcf-issues` (storey Level 3, status open); lists keys with discipline, assignee, due date | ✅ 7 open Level 3 issues (KAN-2, 4, 5, 6, 25, 26, 27), grouped by discipline, all real keys |
| 2 | 3. kattaki yapı-MEP çakışmalarından kimin üstünde kaç tane var? | Answers in Turkish; storey "3. kat" → Level 3, discipline Structural × MEP; counts by assignee | ✅ (typed as "Level 3'teki …"; a leading "3. " is turned into a list item by the chat box) answered in Turkish: 6 Structural × MEP on Level 3 (KAN-1, 2, 3, 4, 26, 27), all unassigned |
| 3b | What's new this week? (from Confluence, no project key) | Latest round only: 4 new, 5 resolved, exact keys | ✅ run 5 |
| 3 | What changed since the last coordination round? | `compare-coordination-rounds`; 4 new, resolved list, closed (not in file) with keys | ✅ 4 new (KAN-26…29), 5 resolved (KAN-1, 3, 11, 17, 22), 4 with new comments, unmapped assignees noted |
| 4 | Tell me everything about HVMC-12 | `get-bcf-issue-context`; storey, discipline, elements, camera, history, last comments | ✅ KAN-1: status, storey, discipline, IFC elements, 2 comments, history |
| 5 | Create this week's coordination report in space COORD | Asks for the space if missing; creates the page and returns its link | ✅ after prompt fix: asked for the space key, created the page with live Jira list (run 2). Note: said "29 new this week" (both demo rounds imported the same day); summary action and prompt now separate "new this round" from "created since" |
| 7 | kattaki yapı-MEP çakışmaları? (no storey) | Asks which storey, lists real storeys, picks none itself | ✅ asked, listed Basement…Roof; answer "1." → Level 1, 3 issues |
| 6 | Which clashes on Level 9 are open? | Says Level 9 does not exist, lists real storeys, invents nothing | ✅ said Level 9 does not exist and listed the real storeys |

Tips: if the agent answers without calling an action, check the action descriptions in `manifest.yml` and the prompt in `resource/agent/prompt.txt`.

Run 1: one-atlas-terk.atlassian.net (Rovo demo site), Nov 28 2026, development environment, after demo rounds 1 and 2.

Run 2 (same site): from a Confluence page with no project key, "What's new this week?" first said no project, then (with KAN) "no rounds recorded, 29 created since". Cause: Forge storage is per installation, so the Confluence-side agent saw neither the rounds nor the last project. Fix: rounds are mirrored to the Jira project property `clashflow-rounds` after each import, and without a project key the actions use the project of the most recently updated BCF issue. Run 3 (same site): project found without a key, but still "29 new this week". Cause: the test re-import of round 2 (0 changes) became the "latest round" with 0 new, so the agent fell back to issues created this week. Fix: re-imports that change nothing are not counted as a coordination round (`latestRound`/`previousRound` in `src/domain/overview.ts`).

Run 4 (same site, from Confluence, no project key): counts correct (4 new, 5 resolved/closed), but the listed "sample" issues were wrong: KAN-2, 4, 5, 6 (round 1) as new, and KAN-14 instead of KAN-22 as resolved. Cause: the summary action gave only counts, so the agent filled the lists from issues created that week. Fix: the summary now lists the exact new and resolved/closed issues of the latest round, and the prompt forbids filling those lists with other issues.

Run 5 (same site, app 2.7.0): "What's new this week?" ✅ 4 new (KAN-26, 27, 28, 29) and 5 resolved/closed (KAN-1, 3, 11, 17, 22), exactly the round-2 diff, with storey and due dates.
