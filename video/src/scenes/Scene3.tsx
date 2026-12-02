import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { Counter } from '../components/Counter';
import { FlyOut } from '../components/FlyOut';
import { NarrationTrack } from '../components/Narration';
import { TopBar, WithArrows } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { SCENE_3 as R } from '../timing';

export const SCENE3 = scheduleScene(SCENE_PLANS[3]);
const S = SCENE3;
const { at, word } = timeHelpers(S);

const T31 = at('3.1');
const T32 = at('3.2');
const T33 = at('3.3');
const END = S.durationSec;
const RESULT_AT = T33 + 2.6;
const COUNTER_AT = RESULT_AT + 1.5;

const SEGMENTS = retime(
  R.file,
  [
    { out: 0, src: 2.2 },
    { out: T31 + 0.4, src: 3.1 }, // click "Load demo project"
    { out: T31 + 1.6, src: 6.3 }, // parsed + compared → preview
    { out: T31 + 2.2, src: 6.9, hold: true }, // freeze the preview for callouts
    { out: T33 - 0.1, src: 16.9, cut: true },
    { out: T33 + 0.6, src: 17.7 }, // click "Import 25 topics"
    { out: RESULT_AT, src: 75.3 }, // progress at 4x, jump to the end
    { out: END, src: 79.3 },
  ],
  END,
);

const LIST: { x: number; y: number; w: number; h: number } = { x: 384, y: 600, w: 1400, h: 395 };

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: T32 - 0.2, box: LIST, pad: 0.98 },
  { t: word('3.2', 'preview') - 0.2, box: R.targets.previewCounts.box, pad: 0.88 },
  { t: T33 - 0.3 },
  { t: RESULT_AT + 0.2, box: { x: 384, y: 306, w: 1400, h: 191 }, pad: 0.9 },
];

const CALLOUT_END = sec(word('3.2', 'preview') - 0.3);

export const Scene3: React.FC = () => {
  const frame = useCurrentFrame();
  const dim = interpolate(frame, [sec(COUNTER_AT) - 6, sec(COUNTER_AT) + 6], [0, 0.62], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ fontFamily }}>
      <AnimatedBackground />
      <TopBar
        items={[
          { text: 'Parsed in your browser', from: sec(T31) },
          { text: 'Each clash → a Jira issue', from: sec(T33) },
        ]}
      />
      <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={0} dim={dim}>
        <Callout text="Snapshot" box={R.targets.snapshotColumn.box} from={Math.min(sec(word('3.2', 'IFC')), CALLOUT_END - sec(1.6))} to={CALLOUT_END} side="top" distance={70} />
        <Callout text="Storey" box={R.targets.storeyColumn.box} from={sec(word('3.2', 'storey'))} to={CALLOUT_END} side="top" distance={60} />
        <Callout text="Discipline" box={R.targets.disciplineColumn.box} from={sec(word('3.2', 'discipline'))} to={CALLOUT_END} side="top" distance={140} />
      </BrowserFrame>

      {/* 25 clashes → 25 Jira issues */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 60 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 56 }}>
          <Counter value={25} from={sec(COUNTER_AT)} size={200} label="clashes" labelColor={C.sky} />
          <FlyOut from={sec(COUNTER_AT) + 8}>
            <div style={{ fontSize: 120, fontWeight: 800, color: C.white }}>
              <WithArrows text="→" size={120} />
            </div>
          </FlyOut>
          <Counter value={25} from={sec(COUNTER_AT) + 12} size={200} color={C.blue} label="Jira issues" labelColor={C.sky} />
        </div>
      </AbsoluteFill>

      <Captions lines={S.lines} />
      <NarrationTrack lines={S.lines} />
    </AbsoluteFill>
  );
};
