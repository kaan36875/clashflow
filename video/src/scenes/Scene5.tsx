import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { Counter } from '../components/Counter';
import { FlyOut } from '../components/FlyOut';
import { KineticText } from '../components/KineticText';
import { NarrationTrack } from '../components/Narration';
import { Stamp } from '../components/Stamp';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { SCENE_5 as R, SCENE_7 } from '../timing';

export const SCENE5 = scheduleScene(SCENE_PLANS[5]);
const S = SCENE5;
const { at, end, word } = timeHelpers(S);

const T51 = at('5.1');
const T52 = at('5.2');
const T53 = at('5.3');
const W_FOUR = word('5.2', 'four');
const W_NINE = word('5.2', 'nine');
const W_FIVE = word('5.2', 'five');
const W_ONE = word('5.2', 'one');
const W_OVERVIEW = word('5.3', 'overview');
const W_CLICK = word('5.3', 'click');
/** Counters leave shortly after "five", then the Changed tab is shown. */
const STATS_EXIT = W_FIVE + 0.7;
/** Cut to the "Not in file" row: late enough that "5 resolved" stays readable (≥ 1.5 s). */
const NOT_IN_FILE_AT = W_ONE + 1.0;
const ENTER = end('5.1') - 0.5;
const PREVIEW_AT = T52 + 0.2;
const RESULT_AT = T53 + 2.2;
const END = S.durationSec;

const SEGMENTS = retime(
  R.file,
  [
    { out: ENTER - 0.3, src: 5.4 },
    { out: ENTER + 0.5, src: 7.2 }, // "Load demo round 2"
    { out: PREVIEW_AT, src: 10.3 }, // compare with Jira
    { out: STATS_EXIT - 0.2, src: 24.6, cut: true }, // "Changed (9)" tab
    { out: STATS_EXIT + 0.6, src: 25.8 },
    { out: NOT_IN_FILE_AT, src: 32.5, cut: true }, // "Not in file (1)", row already shown
    { out: T53 - 0.2, src: 37.6, cut: true }, // Import 13 topics
    { out: T53 + 0.5, src: 38.4 },
    { out: RESULT_AT, src: 62.3 }, // progress at 4x
    { out: W_OVERVIEW - 0.4, src: 0.2, file: SCENE_7.file }, // overview with round-2 heatmap
    { out: W_OVERVIEW + 1.6, src: 2.0, file: SCENE_7.file, hold: true },
  ],
  END,
);

const HEATMAP = SCENE_7.targets.heatmapRound2.box;
const CELL = SCENE_7.targets.heatmapCellL3StructMep.box;

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: PREVIEW_AT + 0.1, box: R.targets.previewCounts.box, pad: 0.92 },
  { t: STATS_EXIT - 0.1, box: { x: 384, y: 600, w: 1400, h: 400 }, pad: 0.95 },
  { t: NOT_IN_FILE_AT + 0.05, box: { x: 384, y: 500, w: 1400, h: 160 }, pad: 0.92, dur: 0.5 },
  { t: T53 - 0.3 },
  { t: RESULT_AT + 0.1, box: { x: 384, y: 200, w: 1400, h: 192 }, pad: 0.92 },
  { t: W_OVERVIEW - 0.4 },
  { t: W_OVERVIEW + 0.3, box: HEATMAP, pad: 0.95 },
  { t: W_CLICK - 0.3, box: { x: CELL.x - 260, y: CELL.y - 120, w: CELL.w + 520, h: CELL.h + 240 }, pad: 0.9 },
];

const STATS: { value: number; label: string; color: string; at: number }[] = [
  { value: 4, label: 'new', color: C.blue, at: W_FOUR },
  { value: 9, label: 'changed', color: C.white, at: W_NINE },
  { value: 15, label: 'unchanged', color: C.white, at: W_NINE + 0.12 },
  { value: 1, label: 'gone', color: C.red, at: W_NINE + 0.25 },
];

export const Scene5: React.FC = () => {
  const frame = useCurrentFrame();
  const statsExit = sec(STATS_EXIT);
  const dim = interpolate(frame, [sec(W_FOUR) - 6, sec(W_FOUR), statsExit, statsExit + 8], [0, 0.45, 0.45, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill style={{ fontFamily }}>
      <AnimatedBackground />

      {/* 5.1 – One week later… */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
        <KineticText text="One week later…" from={sec(T51) - 4} size={180} mode="blur" stagger={4} exitAt={sec(ENTER) - 8} exitDir="zoom" />
      </AbsoluteFill>

      <TopBar items={[{ text: 'Open clashes by storey × discipline', from: sec(W_OVERVIEW) }]} />
      <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={sec(ENTER)} dim={dim}>
        <Callout text="5 resolved" box={R.targets.changesColumn.box} from={sec(Math.max(word('5.2', 'resolved'), STATS_EXIT + 0.3))} to={sec(NOT_IN_FILE_AT - 0.1)} side="top" distance={60} />
        <Callout text="Gone from the model" box={R.targets.notInFileRow.box} from={sec(NOT_IN_FILE_AT + 0.2)} to={sec(T53 - 0.3)} side="bottom" distance={90} />
        <Callout text="Opens in Jira" box={CELL} from={sec(W_CLICK)} side="bottom" distance={90} />
      </BrowserFrame>

      {/* 5.2 – No duplicates + floating counters */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 40, display: 'flex', justifyContent: 'center' }}>
        <FlyOut exitAt={statsExit}>
          <Stamp text="No duplicates." from={sec(T52) + 4} color={C.blue} size={56} rotate={-4} />
        </FlyOut>
      </div>
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingTop: 120 }}>
        <div style={{ display: 'flex', gap: 34 }}>
          {STATS.map((s) => (
            <Counter key={s.label} value={s.value} from={sec(s.at)} size={150} color={s.color} label={s.label} card exitAt={statsExit} duration={12} />
          ))}
        </div>
      </AbsoluteFill>

      <Captions lines={S.lines} />
      <NarrationTrack lines={S.lines} />
    </AbsoluteFill>
  );
};
