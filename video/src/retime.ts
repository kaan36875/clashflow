import { SCENES } from './timing';
import { sec } from './theme';

/**
 * A sync point: at scene time `out` (seconds) the recording shows source time `src`.
 * Between two keys the clip is retimed automatically:
 * - source runs 1–4x faster than output → played at that rate,
 * - more than 4x → jump cut, the last part is played at 4x,
 * - slower than 1x → played at 1x, then frozen on the target frame,
 * - `hold` on a key → that frame is frozen until the next key,
 * - `cut` on a key (or a different file) → previous part just runs at 1x until the cut.
 */
export type SyncKey = {
  out: number;
  src: number;
  file?: string;
  hold?: boolean;
  cut?: boolean;
};

export type Segment = {
  file: string;
  /** Frames within the scene. */
  from: number;
  durationInFrames: number;
  /** Source position (seconds) at the start of the segment. */
  src: number;
  rate: number;
  freeze: boolean;
};

export const MAX_RATE = 4;

const fileDuration = (file: string): number => {
  const s = Object.values(SCENES).find((x) => x.file === file);
  if (!s) throw new Error(`Unknown recording ${file}`);
  return s.durationSec;
};

const push = (out: Segment[], file: string, a: number, b: number, src: number, rate: number, freeze: boolean): void => {
  const from = sec(a);
  const durationInFrames = sec(b) - from;
  if (durationInFrames <= 0) return;
  // Never run past the end of the file: play to the end, then freeze the last frame.
  const end = fileDuration(file) - 0.1;
  if (!freeze && src + (b - a) * rate > end + 1e-3) {
    const playable = Math.max(0, (end - src) / rate);
    const playFrames = sec(a + playable) - from;
    if (playFrames > 0) out.push({ file, from, durationInFrames: playFrames, src, rate, freeze: false });
    push(out, file, a + playable, b, end, 1, true);
    return;
  }
  out.push({ file, from, durationInFrames, src, rate, freeze });
};

export const retime = (defaultFile: string, keys: SyncKey[], untilOut: number): Segment[] => {
  const out: Segment[] = [];
  keys.forEach((k, i) => {
    const file = k.file ?? defaultFile;
    const next = keys[i + 1];
    if (!next) {
      if (k.hold) push(out, file, k.out, untilOut, k.src, 1, true);
      else push(out, file, k.out, untilOut, k.src, 1, false);
      return;
    }
    const dOut = next.out - k.out;
    const nextFile = next.file ?? defaultFile;
    if (dOut <= 0) return;
    if (k.hold) {
      push(out, file, k.out, next.out, k.src, 1, true);
      return;
    }
    if (next.cut || nextFile !== file) {
      push(out, file, k.out, next.out, k.src, 1, false);
      return;
    }
    const dSrc = next.src - k.src;
    const r = dSrc / dOut;
    if (r <= 0) {
      push(out, file, k.out, next.out, k.src, 1, true);
    } else if (r < 1) {
      push(out, file, k.out, k.out + dSrc, k.src, 1, false);
      push(out, file, k.out + dSrc, next.out, next.src, 1, true);
    } else if (r > MAX_RATE) {
      push(out, file, k.out, next.out, next.src - dOut * MAX_RATE, MAX_RATE, false);
    } else {
      push(out, file, k.out, next.out, k.src, r, false);
    }
  });
  return out;
};
