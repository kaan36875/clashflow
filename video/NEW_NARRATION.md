# New narration for the cold open (Scene 0)

Generate these three lines in the same voice tool and voice as the existing narration.
Save them into `video/public/` with exactly these file names.

| id  | file                 | text |
|-----|----------------------|------|
| 0.1 | `narration-0-1.mp3`  | Here's how we got there. |
| 0.2 | `narration-0-2.mp3`  | I'm a civil engineer on a Revit reinforcement modelling team. |
| 0.3 | `narration-0-3.mp3`  | On a building project, the structural, mechanical and architectural models collide in hundreds of places, and every week someone has to track who fixes which one. |

Order in the video: 3 s teaser with music only (agent answer, then the Confluence report) → 0.1 → 0.2 → 0.3 → Scene 1 (1.1–1.3, unchanged).

Line 0.1 follows the teaser and introduces the walkthrough. Read it as a turn ("…here's how we got there"), not as an ending.

## Lines for `narration-info.txt`

`video-src/invideo/narration-info.txt` was missing. It has been rebuilt from `src/narration.ts` (texts verbatim), and these three lines were added at the top:

```
Narration 0.1.mp3: Here's how we got there.
Narration 0.2.mp3: I'm a civil engineer on a Revit reinforcement modelling team.
Narration 0.3.mp3: On a building project, the structural, mechanical and architectural models collide in hundreds of places, and every week someone has to track who fixes which one.
```

If you change the wording when recording, change it in this file too. The captions use this text, and the on-screen animations are timed to the words `revit`, `structural`, `mechanical`, `architectural`, `collide`, `hundreds`, `every` and `track`. If one of those words disappears, `npm run lint` still passes, but the Scene 0 preview throws `Word "…" not found in 0.x`.

## After dropping in the mp3s (run from `video/`)

```bash
bash scripts/measure-audio.sh > scripts/audio.csv
node scripts/gen-narration.mjs ../video-src/invideo/narration-info.txt scripts/audio.csv src/narration.ts
npm run lint
```

`measure-audio.sh` needs `ffmpeg`/`ffprobe` on PATH.

## How the placeholders work

- Until the mp3s exist, `src/narrationPlaceholders.ts` provides 0.1–0.3 with **estimated** durations (2.6 words/s, the pace of the existing voice). It plays no audio, but captions and animations run.
- After `gen-narration.mjs` runs, the measured entries in `src/narration.ts` take over automatically. No code change is needed.
- The id scheme needed no change. `Narration (\d)\.(\d)` and `narration-(\d)-(\d)` both accept `0`.
- Once the real audio is in, you can delete the `PLACEHOLDERS` entries (or leave them, since they are ignored).

## Music

The music was cut to the old 3922-frame edit, so its ending lands on the end card. The song is now anchored to the end of the video (`SONG_FRAMES` in `src/Main.tsx`), so that still holds. Before it, a piece of the song's main section (from 44 s) plays under the cold open and cross-fades (0.5 s) into the song's start. Because of the readability fixes in Scenes 1–7, that join now falls a few seconds into Scene 1, under the voice at music-bed level. **Listen to that join.** If it clashes, change `COLD_OPEN_FROM` / `COLD_OPEN_XFADE` in `src/components/BackgroundMusic.tsx`.
