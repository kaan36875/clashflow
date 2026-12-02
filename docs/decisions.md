# Decisions and deviations from IMPLEMENTATION_PLAN.md

| # | Decision | Why |
|---|---|---|
| 1 | Product name **Clashflow** (plan: "BCF Bridge"). | Owner's choice. Check Marketplace for name clashes before Phase 7. |
| 2 | Runtime `nodejs24.x`, arm64. | The manifest reference (Nov 2026) marks 24 as recommended. |
| 3 | Storage via **`@forge/kvs`**. | KVS moved out of `@forge/api`. Value limit 240 KiB, key ≤ 500 chars. |
| 4 | **TypeScript pinned to 5.9.x**. | The Forge bundler compiles with `ts-loader` (no `transpileOnly`), which needs the TypeScript JS API. TypeScript 7 has none, so a deploy would fail. `noEmit` moved from `tsconfig.json` to the `typecheck` script for the same reason. |
| 5 | Function keys shortened (`fn-search`, `fn-report`…). | Forge rejects function keys longer than 23 characters (found with the CLI's manifest validator). |
| 6 | One function per Rovo action instead of a single router. | Action handlers receive no reliable action key; separate exports are simpler and still small. |
| 7 | One `static/` Vite package building three apps (`static/dist/<app>`). | One `node_modules`, shared components, and `@shared` aliasing `shared/`. Avoids workspace issues with the Forge bundler. |
| 8 | **Enrichment runs in the browser**; the element index is not stored in KVS. | The index can be several MB; only the derived storey, discipline, types and names are stored on each issue. Re-importing with a new index refreshes them. |
| 9 | Change detection = **fingerprint + 3-way field diff**. | The fingerprint (hash of the synced fields, comment and viewpoint GUIDs) skips unchanged topics without Jira writes. For changed topics each field is compared with the last synced BCF value (`sync` in the property) and the current Jira value: changed only in BCF → apply; changed in both → conflict (Jira wins unless the user ticks it); BCF already equal to Jira → no-op. This also makes export → re-import idempotent. |
| 10 | Comment GUID ↔ Jira comment id map kept in a second issue property `bcf-comments`. | One write per issue instead of one property per comment. Not indexed. |
| 11 | Marker label `bcf` on every imported issue, plus `bcf-type-<type>`. | Reliable base JQL (`labels = bcf`) that does not depend on property index lag. |
| 12 | Uploads: **browser FormData first, automatic fallback to the backend** (base64 → resolver → hand-built multipart). | `@forge/api`'s `RequestInit.body` does not accept `FormData`, so the backend builds multipart itself. Mode is remembered per session. Verify both with the Diagnostics tab (Spike A/A2). |
| 13 | Attachments are downloaded with `/rest/api/3/attachment/content/{id}?redirect=false`. | Avoids the redirect to the media CDN (CSP). |
| 14 | **Thumbnails (≤ 28 KB JPEG) are always stored in KVS**; the panel shows them at once and swaps in the full attachment when it loads. | Spike C fallback becomes progressive loading: works even if attachment fetching is blocked. |
| 15 | Jira-native comments get a stable GUID (`stableGuid("jira-comment:<id>")`) on export and are recorded in `bcf-comments`. | Re-importing the exported file does not duplicate them. |
| 16 | Topics created in Jira are exported without `TopicType`. | A TopicType would add a `bcf-type-*` label on re-import, breaking idempotency. |
| 17 | Rovo actions filter in memory after one paged JQL load (≤ 1000 issues). | Flexible storey matching ("3. kat", "L03") and discipline synonyms ("yapı-MEP") are not expressible in JQL. Returns which storey matched, or the list of real storeys when nothing matches, so the agent cannot invent one. |
| 18 | `rovo:mcp` not in the manifest yet. | Preview module; add it only after Spike D confirms a production deploy works. |
| 19 | Confluence report includes a static table **and** the Jira issues macro. | The macro may need a `serverId` on some sites; the static tables always render. Verify on the demo site. |
| 20 | Project page `layout: basic`. | Full-width page with Atlaskit tabs. |
| 21 | The project page has a `Diagnostics` tab with the four Phase 0 spikes. | Lets anyone verify upload/zip/attachment/Rovo behaviour on a given site in one click. |

## Import lookups are cached per import (Phase 6 performance)
The browser sends topics to `applyTopics` in batches of 5, and each call used to look up the issue type, the priority list and every assignee again. A 200-topic file made 702 Jira calls (3.5 per topic, 216 of them user searches). These lookups are now kept in KVS under `importcache:<projectId>:<importId>` between batches and deleted by `finishImport`: 429 calls (2.1 per topic). A re-import with no changes makes 7 calls. `tests/stress.test.ts` prints the profile and fails above 12 calls per topic. Setting the `bcf` property in the create request was rejected: it depends on comments and status moves made after creation, so it would still need a second write.
The import result now shows the run time (record `at` → `finishedAt`, attachment uploads included). Files over 200 MB are refused before being read into the browser.

## Issue panel sizing
`viewportSize: medium` on `jira:issuePanel` fixed the panel at ~262 px, so the snapshot and details scrolled inside the iframe. It is removed: without it Forge resizes the panel to its content. The panel page also overrides `@atlaskit/css-reset`'s `html, body { height: 100% }` so the measured height follows the content.

## Two apps: judges vs Marketplace
Submitting an app to the Marketplace stops its installation link from working, and the judges install via that link. So there are two registrations of the same code:
- `cf8c1a46-…` (branch `main`, this folder): judges' app, shared by installation link (`docs/testing.md`). Never submit it to the Marketplace.
- `b78764d9-…` (branch `marketplace`, worktree `../clashflow-marketplace`): Marketplace listing only. The branch differs from `main` only in `app.id`; merge `main` into it before each Marketplace deploy.

## Demo video (`video/`, Remotion)
- Separate Remotion project, not part of the Forge app. Source media lives in `video-src/` (git-ignored) and is copied into `video/public/` (also git-ignored).
- Narration files carry silence padding; `video/scripts/measure-audio.sh` + `gen-narration.mjs` record the real speech start/end and internal pauses in `src/narration.ts`, so sentences play back-to-back with 0.3 s gaps and captions anchor word timing at punctuation pauses.
- Background music: "The Mountain – Promo" from Pixabay, chosen by the author; the file stays out of git (`video/public/*.mp3`). It starts at 4 s (where the beat comes in) and repeats one 32 s phrase (76 s → 44 s, waveform similarity 0.998) so the track's own ending lands on the end card. Level 0.07 under the voice (about 7 dB below it), 0.2 in the intro and outro.
- Scene 5.3 has no recording of a heatmap click or the Jira list; it uses the round-2 overview from `scene-7.mp4` (0–2 s) with a zoom and an "Opens in Jira" callout instead.
- Scene 1 shows its text beats in narration order ("BCF is open." on 1.1, "Jira treats it as an attachment." on 1.2), so the headline always matches the sentence being spoken.
- Camera zoom is capped at 2.2x: beyond that the 1080p recordings look soft.
- Transitions are custom CSS presentations; the built-in `crossZoom`/`blurSlide` need experimental canvas shaders.
- Cold open for judges who don't know BIM (Scene 0): a 3 s teaser of the end result (agent answer with HVMC keys, then the Confluence report; both taken from `scene-6.mp4`, so no invented numbers), then "Here's how we got there.", then the problem in plain language (0.2, 0.3), before Scene 1 introduces BCF. Scene 1 is unchanged; its logo build now works as a title card.
- Narration 0.1–0.3 has no recording yet. `src/narrationPlaceholders.ts` estimates the timing (2.6 words/s) and plays no audio. Once the mp3s are measured into `narration.ts`, the real timing replaces it automatically. The id scheme already accepts scene `0`. Steps: `video/NEW_NARRATION.md`. `video-src/invideo/narration-info.txt` was missing; it was rebuilt from `narration.ts` (texts verbatim).
- Readability rule: every on-screen text stays up for at least max(1.5 s, 0.3 s per word). The fixes changed no narration text: small gaps before 6.3/6.4/6.5/7.2, longer tails on Scenes 1/4/7, and callouts that start earlier or end later (Scenes 3–7). Line 6.1 was already ~2.5 s on screen (its 18 s mp3 is mostly trailing silence the scheduler cuts), so it was not shortened.
- Music: the song is anchored to the end of the video (`SONG_FRAMES = 3922`, the edit it was cut for), so its ending still lands on the end card. A cue from the main section (44 s) plays under the cold open and cross-fades into the song's start.
