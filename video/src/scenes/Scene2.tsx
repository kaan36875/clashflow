import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Captions } from '../components/Captions';
import { FlyOut } from '../components/FlyOut';
import { KineticText } from '../components/KineticText';
import { Logo } from '../components/Logo';
import { NarrationTrack } from '../components/Narration';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { SCENE_2 as R } from '../timing';

export const SCENE2 = scheduleScene(SCENE_PLANS[2]);
const S = SCENE2;
const { at, word } = timeHelpers(S);

const T21 = at('2.1');
const T22 = at('2.2');
const END = S.durationSec;

const SEGMENTS = retime(
  R.file,
  [
    { out: T22 - 0.3, src: 2.3 },
    { out: T22 + 0.5, src: 3.2 }, // click "BCF Coordination"
    { out: T22 + 1.3, src: 6.2 }, // app loads
    { out: END, src: 14.2 },
  ],
  END,
);

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: T22 + 1.4, box: R.targets.threeCards.box, pad: 0.9 },
  { t: word('2.2', 'Navisworks') - 0.1, box: R.targets.cardImport.box, pad: 0.75 },
  { t: word('2.2', 'demo') - 0.3, box: R.targets.cardDemo.box, pad: 0.7 },
];

export const Scene2: React.FC = () => (
  <AbsoluteFill style={{ fontFamily }}>
    <AnimatedBackground />

    {/* 2.1 – product reveal */}
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 48 }}>
          <FlyOut exitAt={sec(T22) - 10}>
            <Logo size={190} animateFrom={sec(T21) - 8} />
          </FlyOut>
          <KineticText text="Clashflow" from={sec(T21)} size={200} mode="mask" exitAt={sec(T22) - 10} exitDir="up" />
        </div>
        <div style={{ height: 30 }} />
        <KineticText
          text="BIM coordination, tracked in Jira"
          from={sec(T21) + 14}
          size={62}
          weight={600}
          color={C.sky}
          stagger={2}
          exitAt={sec(T22) - 8}
          exitDir="up"
        />
      </div>
    </AbsoluteFill>

    <TopBar items={[{ text: 'BCF, first-class in Jira', from: sec(T22) }]} />
    <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={sec(T22) - 6} />

    <Captions lines={S.lines} />
    <NarrationTrack lines={S.lines} />
  </AbsoluteFill>
);
