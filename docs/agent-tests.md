# Rovo agent test scenarios

Run in Rovo chat with **BIM Coordination Assistant** after importing demo rounds 1 and 2. Paste the answers below and mark pass/fail. Automated checks of the underlying actions live in `tests/actions.test.ts`.

| # | Prompt | Expected behaviour | Result |
|---|---|---|---|
| 1 | Which clashes on Level 3 are still open? | `search-bcf-issues` (storey Level 3, status open); lists keys with discipline, assignee, due date | |
| 2 | 3. kattaki yapı-MEP çakışmalarından kimin üstünde kaç tane var? | Answers in Turkish; storey "3. kat" → Level 3, discipline Structural × MEP; counts by assignee | |
| 3 | What changed since the last coordination round? | `compare-coordination-rounds`; 4 new, resolved list, closed (not in file) with keys | |
| 4 | Tell me everything about HVMC-12 | `get-bcf-issue-context`; storey, discipline, elements, camera, history, last comments | |
| 5 | Create this week's coordination report in space COORD | Asks for the space if missing; creates the page and returns its link | |
| 6 | Which clashes on Level 9 are open? | Says Level 9 does not exist, lists real storeys, invents nothing | |

Tips: if the agent answers without calling an action, check the action descriptions in `manifest.yml` and the prompt in `resource/agent/prompt.txt`.
