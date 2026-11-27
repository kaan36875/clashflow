# Clashflow – rules for Claude Code

Read the relevant section of `IMPLEMENTATION_PLAN.md` before each phase. Do not call a phase done until its DoD is met. Verify uncertain Forge platform behaviour (Forge MCP server or developer.atlassian.com) instead of guessing. Record decisions and deviations in `docs/decisions.md`.

## Commands
- `npm test` · `npm run typecheck` · `npm run build:ui` · `npm run demo`
- Forge CLI needs Node ≥ 24.22.1. `forge lint` and `npm test` must pass before `forge deploy`.

## Code rules
- TypeScript `strict`, no `any` (use `unknown` + zod). TypeScript stays on 5.x: Forge's bundler uses ts-loader, which needs the TS JS API (TS 7 has none).
- No egress: only Jira and Confluence APIs. Every Jira/Confluence call goes through `src/jira/client.ts` (retry, backoff, typed errors).
- Resolvers finish in < 20 s; long work is chunked by the browser (`static/src/project/importEngine.ts`).
- Check property size before writing (`fitProperty`, ≤ 30 KB).
- `shared/` is pure TypeScript usable in browser and Node: no Node-only APIs there.
- All user-facing text and code comments in English.
- One resolver function; one function per Rovo action (function keys ≤ 23 chars); long prompt in `resource/agent/prompt.txt`.
- No secrets, never commit `.env`. Use synthetic or open data only; never customer project data.
