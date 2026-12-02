import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { NarrationTrack } from '../components/Narration';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { fontFamily, sec } from '../theme';
import { SCENE_4 as R } from '../timing';

export const SCENE4 = scheduleScene(SCENE_PLANS[4]);
const S = SCENE4;
const { at, word } = timeHelpers(S);

const T41 = at('4.1');
const W_ISSUE = word('4.1', 'issue');
const W_SNAPSHOT = word('4.1', 'snapshot');
const W_ELEMENTS = word('4.1', 'elements');
const W_GUIDS = word('4.1', 'GUIDs');
const W_CAMERA = word('4.1', 'camera');
const W_REVISION = word('4.1', 'revision');
const END = S.durationSec;

const SEGMENTS = retime(
  R.file,
  [
    { out: 0, src: 6.6 },
    { out: W_ISSUE + 0.2, src: 8.3 }, // card clicked → issue opens
    { out: W_SNAPSHOT - 1.0, src: 14.6 }, // app menu → BCF Topic (sped up)
    { out: W_SNAPSHOT - 0.2, src: 17.4 }, // snapshot appears
    { out: W_ELEMENTS - 0.1, src: 18.6 },
    { out: W_ELEMENTS, src: 23.0, cut: true },
    { out: W_GUIDS - 0.2, src: 26.0 }, // scroll to Elements + Camera
    { out: W_CAMERA + 0.6, src: 27.4 },
    { out: W_REVISION - 0.4, src: 29.8, cut: true },
    { out: W_REVISION + 0.5, src: 31.2 }, // scroll to Revision history
    { out: END, src: 32.6 },
  ],
  END,
);

const LEFT_COLUMN = { x: 340, y: 570, w: 780, h: 360 };

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: W_SNAPSHOT - 0.1, box: R.targets.snapshot.box, pad: 0.85 },
  { t: W_ELEMENTS + 0.3, box: LEFT_COLUMN, zoom: 1.5 },
  { t: W_REVISION - 0.1, box: { x: 340, y: 560, w: 780, h: 330 }, zoom: 1.5 },
];

export const Scene4: React.FC = () => (
  <AbsoluteFill style={{ fontFamily }}>
    <AnimatedBackground />
    <TopBar items={[{ text: 'Every issue keeps its BIM context', from: sec(T41) }]} />
    <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={0}>
      <Callout text="IFC GUIDs" box={R.targets.ifcGuids.box} from={sec(W_GUIDS)} to={sec(W_REVISION - 0.4)} side="right" distance={70} />
      <Callout text="Camera" box={R.targets.camera.box} from={sec(Math.min(W_CAMERA, W_REVISION - 0.4 - 1.6))} to={sec(W_REVISION - 0.4)} side="right" distance={70} />
      <Callout text="Revision history" box={R.targets.revisionHistory.box} from={sec(W_REVISION + 0.5)} side="right" distance={70} />
    </BrowserFrame>
    <Captions lines={S.lines} />
    <NarrationTrack lines={S.lines} />
  </AbsoluteFill>
);
