import { NARRATION, type Narration } from './narration';

// PLACEHOLDER narration for sentences whose mp3 has not been recorded yet (see video/NEW_NARRATION.md).
// Durations are ESTIMATES (~2.6 words/s, the pace of the existing voice), so the preview runs and the
// scene is roughly the right length. Once narration-0-x.mp3 is in public/ and narration.ts is regenerated
// (measure-audio.sh + gen-narration.mjs), the measured entry in narration.ts wins automatically and the
// placeholder below is ignored. Placeholders play no audio.

const WORDS_PER_SEC = 2.6;

const placeholder = (id: string, text: string): Narration => {
  const speech = Math.round((text.split(/\s+/).length / WORDS_PER_SEC) * 1000) / 1000;
  return { id, file: `narration-${id.replace('.', '-')}.mp3`, text, durationSec: speech, speechStartSec: 0, speechEndSec: speech, pauses: [] };
};

export const PLACEHOLDERS: Narration[] = [
  placeholder('0.1', "Here's how we got there."),
  placeholder('0.2', "I'm a civil engineer on a Revit reinforcement modelling team."),
  placeholder(
    '0.3',
    'On a building project, the structural, mechanical and architectural models collide in hundreds of places, and every week someone has to track who fixes which one.',
  ),
];

/** True when the sentence has a measured mp3 (i.e. it is in the generated narration.ts). */
export const hasAudio = (id: string): boolean => NARRATION.some((n) => n.id === id);

/** Measured narration if available, otherwise the placeholder. */
export const lineById = (id: string): Narration => {
  const n = NARRATION.find((x) => x.id === id) ?? PLACEHOLDERS.find((x) => x.id === id);
  if (!n) throw new Error(`Unknown narration ${id}`);
  return n;
};
