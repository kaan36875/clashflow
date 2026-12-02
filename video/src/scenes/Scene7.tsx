import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { NarrationTrack } from '../components/Narration';
import { Stamp } from '../components/Stamp';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { SCENE_7 as R } from '../timing';

export const SCENE7 = scheduleScene(SCENE_PLANS[7]);
const S = SCENE7;
const { at, word } = timeHelpers(S);

const T71 = at('7.1');
const T72 = at('7.2');
const DOWNLOADED_AT = 3.9;
const PREVIEW_AT = T72 + 1.0;
const END = S.durationSec;

const SEGMENTS = retime(
  R.file,
  [
    { out: 0, src: 2.6 },
    { out: 1.6, src: 7.3 }, // click "Export .bcfzip"
    { out: DOWNLOADED_AT, src: 23.4 }, // export progress at 4x
    { out: DOWNLOADED_AT + 2.0, src: 25.9, hold: true }, // hold before the recording clicks "Import" (26.5 s)
    { out: T72 - 0.3, src: 36.2, cut: true }, // "Import another file"
    { out: PREVIEW_AT, src: 45.3 }, // re-import the exported file at 4x
    { out: END, src: 50 },
  ],
  END,
);

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: DOWNLOADED_AT + 0.1, box: R.targets.downloadedBanner.box, pad: 0.9 },
  { t: word('7.1', 'original') - 0.3, box: R.targets.exportHeader.box, pad: 0.92 },
  { t: T72 - 0.3 },
  { t: PREVIEW_AT + 0.2, box: R.targets.zeroNewZeroChanged.box, pad: 0.85 },
];

export const Scene7: React.FC = () => (
  <AbsoluteFill style={{ fontFamily }}>
    <AnimatedBackground />
    <TopBar items={[{ text: 'Back to the model as BCF 2.1', from: sec(T71) }]} />
    <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={0}>
      <Callout text="Original GUIDs kept" box={{ x: 384, y: 333, w: 1200, h: 22 }} from={sec(Math.min(word('7.1', 'GUIDs'), T72 - 0.4 - 1.5))} to={sec(T72 - 0.4)} side="bottom" distance={80} />
    </BrowserFrame>
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 200 }}>
      <Stamp text="A true round trip." from={sec(word('7.2', 'true'))} color={C.blue} size={74} rotate={-5} onLight />
    </AbsoluteFill>
    <Captions lines={S.lines} />
    <NarrationTrack lines={S.lines} />
  </AbsoluteFill>
);
