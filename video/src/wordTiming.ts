import type { Narration } from './narration';

export type TimedWord = {
  text: string;
  /** Seconds relative to the voice start of the sentence. */
  start: number;
  end: number;
};

const weightOf = (w: string): number => Math.max(1, w.replace(/[^\p{L}\p{N}]/gu, '').length);
const endsPhrase = (w: string): boolean => /[,.:;!?]$/.test(w);

/**
 * Splits a sentence's speech time across its words proportionally to word length.
 * Internal silences detected in the audio are anchored to the nearest punctuation
 * boundary, which keeps the highlight in sync across commas and full stops.
 */
export const timeWords = (n: Narration): TimedWord[] => {
  const words = n.text.split(/\s+/).filter(Boolean);
  const weights = words.map(weightOf);
  const total = weights.reduce((a, b) => a + b, 0);
  const length = n.speechEndSec - n.speechStartSec;

  // Cumulative weight fraction after word i.
  const cum: number[] = [];
  weights.reduce((acc, w, i) => {
    cum[i] = (acc + w) / total;
    return acc + w;
  }, 0);

  // Anchor each internal pause to a punctuation boundary close in relative time.
  type Anchor = { after: number; pauseStart: number; pauseEnd: number };
  const anchors: Anchor[] = [];
  for (const [ps, pe] of n.pauses) {
    const s = ps - n.speechStartSec;
    const e = pe - n.speechStartSec;
    const f = (s + e) / 2 / length;
    let best = -1;
    let bestDiff = Infinity;
    const minIndex = anchors.length ? anchors[anchors.length - 1].after + 1 : 0;
    for (let i = minIndex; i < words.length - 1; i++) {
      if (!endsPhrase(words[i])) continue;
      const d = Math.abs(cum[i] - f);
      if (d < bestDiff) {
        bestDiff = d;
        best = i;
      }
    }
    if (best >= 0 && bestDiff < 0.18) anchors.push({ after: best, pauseStart: s, pauseEnd: e });
  }

  // Distribute time within each segment between anchors.
  const out: TimedWord[] = [];
  let segFirst = 0;
  let segStart = 0;
  const segments = [...anchors, { after: words.length - 1, pauseStart: length, pauseEnd: length }];
  for (const a of segments) {
    const idx = Array.from({ length: a.after - segFirst + 1 }, (_, k) => segFirst + k);
    const segWeight = idx.reduce((acc, i) => acc + weights[i], 0);
    let t = segStart;
    for (const i of idx) {
      const d = ((a.pauseStart - segStart) * weights[i]) / segWeight;
      out.push({ text: words[i], start: t, end: t + d });
      t += d;
    }
    segFirst = a.after + 1;
    segStart = a.pauseEnd;
  }
  return out;
};

/** Start time (seconds, relative to voice start) of the first word matching `word`. */
export const wordStart = (n: Narration, word: string): number => {
  const needle = word.toLowerCase();
  const w = timeWords(n).find((x) => x.text.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '') === needle);
  if (!w) throw new Error(`Word "${word}" not found in ${n.id}`);
  return w.start;
};
