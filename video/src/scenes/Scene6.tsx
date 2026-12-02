import React from 'react';
import { AbsoluteFill } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { ChatBubble } from '../components/ChatBubble';
import { TurkishFlag } from '../components/Flag';
import { KineticText } from '../components/KineticText';
import { NarrationTrack } from '../components/Narration';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, timeHelpers } from '../schedule';
import { fontFamily, sec } from '../theme';
import { SCENE_6 as R } from '../timing';

export const SCENE6 = scheduleScene(SCENE_PLANS[6]);
const S = SCENE6;
const { at, end, word } = timeHelpers(S);

const T61 = at('6.1');
const T62 = at('6.2');
const T63 = at('6.3');
const T64 = at('6.4');
const T65 = at('6.5');
const W_LIVE = word('6.5', 'live');
// Browser enters right after the voice, so "Just ask." stays readable (≥ 1.5 s).
const ENTER = end('6.1') - 0.05;
const A1_DONE = T62 + 2.3;
/** The Q3 bubble starts in the gap before 6.4 and stays long enough to read (≥ 2.7 s). */
const Q3_FROM = T64 - 0.55;
/** The Q2 (Turkish) bubble starts in the gap before 6.3; the 6.2 callouts leave before it. */
const Q2_FROM = T63 - 1.4;
const CALLOUTS_62_END = Q2_FROM - 0.1;
const Q3_TO = T64 + 2.2;
const END = S.durationSec;

// Question texts exactly as typed in the recording.
const Q1 = "What's new this week?";
const Q2 = "Level 3'teki yapı-MEP çakışmalarından kimin üstünde kaç tane var?";
const Q3 = "Create this week's coordination report in space COORD";

const SEGMENTS = retime(
  R.file,
  [
    { out: ENTER - 0.2, src: 3.0 },
    { out: T62 + 0.6, src: 7.6 }, // Q1 typed + sent
    { out: T62 + 1.3, src: 13.8 }, // thinking, 4x
    { out: A1_DONE, src: 21.0 }, // answer streams, 4x
    { out: A1_DONE + 0.01, src: 21.0, hold: true },
    { out: T63 - 0.2, src: 34.5, cut: true }, // Q2 (Turkish)
    { out: T63 + 0.8, src: 37.4 },
    { out: T63 + 1.4, src: 42.0 }, // thinking, 4x
    { out: T64 - 0.3, src: 47.4 }, // Turkish answer
    { out: T64 - 0.1, src: 56.2, cut: true }, // Q3
    { out: Q3_TO - 0.6, src: 59.7 },
    { out: Q3_TO + 0.1, src: 66.2 }, // "Please review" card
    { out: T65 - 0.1, src: 67.6 }, // Confirm selected
    { out: T65 + 0.8, src: 75.6 }, // creating the page, 4x
    { out: T65 + 1.6, src: 78.2 }, // answer + click link
    { out: T65 + 1.65, src: 83.0, cut: true }, // Confluence page
    { out: W_LIVE - 0.2, src: 85.6 },
    { out: W_LIVE - 0.1, src: 93.6, cut: true }, // live list of open issues
    { out: END, src: 97.6 },
  ],
  END,
);

const CHAT = { x: 1420, y: 180, w: 500, h: 640 };

const CAMERA: CamKey[] = [
  { t: 0 },
  { t: T62 + 1.2, box: CHAT, zoom: 1.6 },
  { t: T63 - 0.3 },
  { t: T63 + 1.3, box: CHAT, zoom: 1.6 },
  { t: Q3_TO, box: R.targets.reviewCard.box, zoom: 1.8 },
  { t: T65 + 0.8, box: R.targets.reportAnswer.box, zoom: 1.8 },
  { t: T65 + 1.6 },
  { t: T65 + 2.2, box: { x: 700, y: 230, w: 820, h: 360 }, pad: 0.9 },
  { t: W_LIVE, box: R.targets.confluenceLiveList.box, pad: 0.95 },
];

const BUBBLE_POS: React.CSSProperties = { right: 520, top: 360 };

export const Scene6: React.FC = () => (
  <AbsoluteFill style={{ fontFamily }}>
    <AnimatedBackground />

    {/* 6.1 – Just ask. */}
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
      <KineticText text="Just ask." from={sec(T61)} size={220} mode="pop" stagger={5} exitAt={sec(ENTER) - 6} exitDir="zoom" />
    </AbsoluteFill>

    <TopBar
      items={[
        { text: 'BIM Coordination Assistant', from: sec(ENTER) },
        { text: 'Meeting report → Confluence', from: sec(T64) },
      ]}
    />
    <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={sec(ENTER)}>
      <Callout text="Real issue data" box={R.targets.a1IssueKeys.box} from={sec(Math.max(word('6.2', 'real'), A1_DONE))} to={sec(CALLOUTS_62_END)} side="left" distance={90} shift={70} outline={false} />
      <Callout
        text="Cites issue keys"
        box={{ x: 1538, y: 274, w: 96, h: 26 }}
        from={sec(word('6.2', 'cites'))}
        to={sec(CALLOUTS_62_END)}
        side="left"
        distance={120}
        shift={-50}
      />
      <Callout
        text={
          <>
            Understands Turkish <TurkishFlag height={30} />
          </>
        }
        box={R.targets.a2Turkish.box}
        from={sec(T63 + 1.4)}
        to={sec(T64 - 0.6)}
        side="left"
        distance={90}
        outline={false}
      />
    </BrowserFrame>

    {/* Typed questions as big chat bubbles */}
    <ChatBubble text={Q1} from={sec(T62) - 6} to={sec(T62 + 1.3)} typeFrames={14} style={BUBBLE_POS} />
    <ChatBubble text={Q2} from={sec(Q2_FROM)} to={sec(T63 + 1.3)} typeFrames={22} style={BUBBLE_POS} />
    <ChatBubble text={Q3} from={sec(Q3_FROM)} to={sec(Q3_TO)} typeFrames={20} style={BUBBLE_POS} />

    <Captions lines={S.lines} />
    <NarrationTrack lines={S.lines} />
  </AbsoluteFill>
);
