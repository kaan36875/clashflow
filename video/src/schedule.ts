import type { Narration } from './narration';
import { lineById } from './narrationPlaceholders';
import { FPS, sec } from './theme';
import { wordStart } from './wordTiming';

/** Pause between two narration sentences (voice end → next voice start). */
export const SENTENCE_GAP = 0.3;
/** Default hold after the last sentence of a scene. */
export const SCENE_TAIL = 0.6;

// Keep a little audio around the detected speech so consonants are not clipped.
const PRE_ROLL = 0.06;
const POST_ROLL = 0.12;

export type ScenePlan = {
  /** Seconds before the first sentence starts (e.g. logo animation). */
  leadIn: number;
  ids: string[];
  tail?: number;
  /** Extra silence (seconds) before a given sentence, on top of SENTENCE_GAP. */
  extraBefore?: Partial<Record<string, number>>;
};

export type PlacedLine = {
  n: Narration;
  /** Seconds within the scene where the voice starts / ends. */
  voiceStart: number;
  voiceEnd: number;
  /** Audio clip placement, in frames within the scene. */
  audioFrom: number;
  audioTrimBefore: number;
  audioDuration: number;
};

export type SceneSchedule = {
  lines: PlacedLine[];
  durationSec: number;
  durationInFrames: number;
  line: (id: string) => PlacedLine;
  /** Frame (within the scene) at which sentence `id` starts. */
  startOf: (id: string) => number;
  endOf: (id: string) => number;
};

export const scheduleScene = (plan: ScenePlan): SceneSchedule => {
  const lines: PlacedLine[] = [];
  let cursor = plan.leadIn;
  plan.ids.forEach((id, i) => {
    const n = lineById(id);
    if (i > 0) cursor += SENTENCE_GAP;
    cursor += plan.extraBefore?.[id] ?? 0;
    const clipStart = Math.max(0, n.speechStartSec - PRE_ROLL);
    const clipEnd = Math.min(n.durationSec, n.speechEndSec + POST_ROLL);
    const pre = n.speechStartSec - clipStart;
    const voiceStart = cursor;
    const voiceEnd = voiceStart + (n.speechEndSec - n.speechStartSec);
    lines.push({
      n,
      voiceStart,
      voiceEnd,
      audioFrom: Math.max(0, sec(voiceStart - pre)),
      audioTrimBefore: sec(clipStart),
      audioDuration: sec(clipEnd - clipStart),
    });
    cursor = voiceEnd;
  });
  const durationSec = cursor + (plan.tail ?? SCENE_TAIL);
  const line = (id: string): PlacedLine => {
    const l = lines.find((x) => x.n.id === id);
    if (!l) throw new Error(`Line ${id} is not in this scene`);
    return l;
  };
  return {
    lines,
    durationSec,
    durationInFrames: Math.ceil(durationSec * FPS),
    line,
    startOf: (id) => sec(line(id).voiceStart),
    endOf: (id) => sec(line(id).voiceEnd),
  };
};

/** Transition length between scenes (frames). Lead-ins are ≥ this so no voice falls inside a transition. */
export const TRANSITION_FRAMES = 15;

/** Cold-open teaser at the start of Scene 0 (no voice, music only): agent answer, then the Confluence report. */
export const TEASER_SEC = 3.0;

export const SCENE_PLANS = {
  0: { leadIn: TEASER_SEC + 0.3, ids: ['0.1', '0.2', '0.3'], extraBefore: { '0.2': 0.3 }, tail: 1.4 },
  1: { leadIn: 1.9, ids: ['1.1', '1.2', '1.3'], tail: 3.0 },
  2: { leadIn: 0.6, ids: ['2.1', '2.2'] },
  3: { leadIn: 0.6, ids: ['3.1', '3.2', '3.3'] },
  4: { leadIn: 0.6, ids: ['4.1'], tail: 1.8 },
  5: { leadIn: 0.6, ids: ['5.1', '5.2', '5.3'] },
  6: { leadIn: 0.6, ids: ['6.1', '6.2', '6.3', '6.4', '6.5'], extraBefore: { '6.3': 1.2, '6.4': 1.5, '6.5': 1.0 } },
  7: { leadIn: 0.6, ids: ['7.1', '7.2'], extraBefore: { '7.2': 0.9 }, tail: 0.9 },
  8: { leadIn: 0.6, ids: ['8.1', '8.2', '8.3'], tail: 3.0 },
} satisfies Record<number, ScenePlan>;

/** Scene-time helpers in seconds: sentence start and the moment a word is spoken. */
export const timeHelpers = (s: SceneSchedule) => ({
  at: (id: string): number => s.line(id).voiceStart,
  end: (id: string): number => s.line(id).voiceEnd,
  word: (id: string, w: string): number => s.line(id).voiceStart + wordStart(s.line(id).n, w),
});
