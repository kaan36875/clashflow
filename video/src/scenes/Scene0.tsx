import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { BrowserFrame } from '../components/BrowserFrame';
import { Callout } from '../components/Callout';
import { Captions } from '../components/Captions';
import { FlyOut } from '../components/FlyOut';
import { KineticText } from '../components/KineticText';
import { NarrationTrack } from '../components/Narration';
import { TopBar } from '../components/TopBar';
import type { CamKey } from '../camera';
import { retime } from '../retime';
import { SCENE_PLANS, scheduleScene, TEASER_SEC, timeHelpers } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { SCENE_6 as R } from '../timing';

// Scene 0 – cold open for viewers who do not know BIM:
// a 3 s teaser of the end result (Rovo agent answer with real HVMC issue keys, then the Confluence
// meeting report, both straight from the Scene 6 recording), "Here's how we got there.",
// then the problem in plain language before Scene 1 introduces BCF.

export const SCENE0 = scheduleScene(SCENE_PLANS[0]);
const S = SCENE0;
const { at, word } = timeHelpers(S);

const T01 = at('0.1');
const T02 = at('0.2');
const T03 = at('0.3');
const W_REVIT = word('0.2', 'revit');
const W_STRUCTURAL = word('0.3', 'structural');
const W_MECHANICAL = word('0.3', 'mechanical');
const W_ARCHITECTURAL = word('0.3', 'architectural');
const W_COLLIDE = word('0.3', 'collide');
const W_HUNDREDS = word('0.3', 'hundreds');
const W_EVERY = word('0.3', 'every');
const W_TRACK = word('0.3', 'track');

/** Teaser shot A (agent answer) runs until CUT, shot B (Confluence report) until TEASER_SEC. */
const CUT = 1.7;
const TEASER_EXIT = sec(TEASER_SEC) - 4;

// Source times from SCENE_6: answer with bold HVMC keys finished at ~21 s; Confluence page loaded at ~83 s.
const SEGMENTS = retime(
  R.file,
  [
    { out: 0, src: 20.3 },
    { out: CUT, src: 83.3, cut: true },
    { out: TEASER_SEC + 1, src: 84.6 },
  ],
  TEASER_SEC + 1,
);

const CHAT = { x: 1420, y: 180, w: 500, h: 640 };

const CAMERA: CamKey[] = [
  { t: -1, box: CHAT, zoom: 1.6 },
  { t: 0, box: R.targets.a1IssueKeys.box, zoom: 1.9, dur: CUT },
  // Hard cut to the Confluence page (same framing Scene 6 uses for the page header).
  { t: CUT - 0.02, box: { x: 700, y: 230, w: 820, h: 360 }, pad: 0.9, dur: 0.01 },
];

type Discipline = { name: string; dot: string; at: number; x: number; tilt: number };

const DISCIPLINES: Discipline[] = [
  { name: 'Structural', dot: C.blue, at: W_STRUCTURAL, x: -540, tilt: -3 },
  { name: 'Mechanical', dot: C.sky, at: W_MECHANICAL, x: 0, tilt: 2 },
  { name: 'Architectural', dot: C.slate, at: W_ARCHITECTURAL, x: 560, tilt: -2 },
];

/** Clash rings on the two overlap seams, relative to the center of the chip row (px) and delay (frames). */
const RINGS: { x: number; y: number; r: number; d: number }[] = [
  { x: -228, y: -6, r: 44, d: 0 },
  { x: 218, y: 10, r: 40, d: 3 },
  { x: -239, y: -66, r: 24, d: 6 },
  { x: 200, y: -64, r: 26, d: 8 },
  { x: -211, y: 66, r: 28, d: 10 },
  { x: 242, y: 68, r: 22, d: 12 },
  { x: -275, y: 40, r: 18, d: 15 },
  { x: 264, y: -36, r: 18, d: 17 },
  { x: -193, y: -78, r: 16, d: 19 },
  { x: 178, y: 80, r: 16, d: 21 },
];

/** Three discipline "models" that slide into each other; red clash rings pop where they overlap. */
const Collision: React.FC<{ exitAt: number }> = ({ exitAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const collideAt = sec(W_COLLIDE) - 4;
  const c = spring({ frame: frame - collideAt, fps, config: { damping: 9, stiffness: 160, mass: 0.8 } });
  const shake = frame > collideAt + 4 && frame < collideAt + 14 ? Math.sin(frame * 2.6) * (collideAt + 14 - frame) * 0.9 : 0;
  return (
    <FlyOut exitAt={exitAt}>
      <div style={{ position: 'relative', width: 1700, height: 240 }}>
        {DISCIPLINES.map((d) => {
          const from = sec(d.at) - 2;
          if (frame < from) return null;
          const s = spring({ frame: frame - from, fps, config: { damping: 12, stiffness: 170, mass: 0.7 } });
          // Slide in just far enough to overlap at the edges; the names must stay readable.
          const x = d.x * (1 - 0.21 * c);
          return (
            <div
              key={d.name}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                display: 'flex',
                alignItems: 'center',
                gap: 22,
                padding: '30px 46px 30px 34px',
                borderRadius: 30,
                background: 'linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0.07))',
                boxShadow: '0 24px 70px rgba(2,8,20,0.45), inset 0 0 0 1.5px rgba(255,255,255,0.24)',
                backdropFilter: 'blur(12px)',
                fontFamily,
                fontWeight: 800,
                fontSize: 62,
                letterSpacing: '-0.03em',
                color: C.white,
                whiteSpace: 'nowrap',
                transform: `translate(-50%, -50%) translate(${x + shake}px, ${(1 - s) * 90}px) rotate(${d.tilt * c}deg) scale(${interpolate(s, [0, 1], [0.6, 1])})`,
                opacity: Math.min(1, s * 1.6),
              }}
            >
              <div style={{ width: 26, height: 26, borderRadius: 8, background: d.dot, boxShadow: `0 0 18px ${d.dot}` }} />
              {d.name}
            </div>
          );
        })}
        <svg width={1700} height={240} viewBox="-850 -120 1700 240" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
          {RINGS.map((r, i) => {
            const p = spring({ frame: frame - collideAt - 6 - r.d, fps, config: { damping: 10, stiffness: 220, mass: 0.6 } });
            if (p <= 0.01) return null;
            return (
              <g key={i} transform={`translate(${r.x} ${r.y}) scale(${p})`} opacity={Math.min(1, p * 1.5)}>
                <circle r={r.r} fill="rgba(229,73,58,0.18)" stroke={C.red} strokeWidth={6} style={{ filter: `drop-shadow(0 0 10px ${C.red})` }} />
                <circle r={r.r * 0.22} fill={C.red} />
              </g>
            );
          })}
        </svg>
      </div>
    </FlyOut>
  );
};

export const Scene0: React.FC = () => (
  <AbsoluteFill style={{ fontFamily }}>
    <AnimatedBackground />

    {/* Teaser: the end result first */}
    <TopBar items={[{ text: 'BIM Coordination Assistant', from: -30 }]} exitAt={TEASER_EXIT} />
    <BrowserFrame content={R.content} segments={SEGMENTS} camera={CAMERA} enterAt={-40} exitAt={TEASER_EXIT}>
      <Callout text="Real issue keys" box={{ x: 1538, y: 274, w: 96, h: 26 }} from={4} to={sec(CUT) - 2} side="left" distance={120} shift={-50} />
    </BrowserFrame>

    {/* 0.1 – Here's how we got there. */}
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
      <KineticText text="Here's how we got there." from={sec(T01) - 3} size={130} mode="blur" stagger={3} exitAt={sec(T02) - 6} exitDir="up" style={{ maxWidth: 1600 }} />
    </AbsoluteFill>

    {/* 0.2 – who is talking */}
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 120 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40 }}>
        <KineticText text="Civil engineer." from={sec(T02)} size={170} mode="mask" exitAt={sec(T03) - 6} exitDir="left" />
        <KineticText
          text="Revit reinforcement modelling team"
          from={sec(W_REVIT) - 2}
          size={64}
          weight={600}
          color={C.sky}
          stagger={2}
          exitAt={sec(T03) - 6}
          exitDir="left"
        />
      </div>
    </AbsoluteFill>

    {/* 0.3 – the problem, in plain language */}
    <div style={{ position: 'absolute', left: 0, right: 0, top: 210, display: 'flex', justifyContent: 'center' }}>
      <KineticText
        text="EVERY WEEK"
        from={sec(W_EVERY)}
        size={40}
        weight={700}
        mode="mask"
        stagger={2}
        color={C.slate}
        style={{ letterSpacing: '0.18em' }}
      />
    </div>
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 56 }}>
        <Collision exitAt={sec(W_TRACK) - 4} />
        {/* Fixed-height slot so the chips do not jump when the label appears. */}
        <div style={{ height: 110 }}>
          <KineticText
            text="Hundreds of clashes."
            from={sec(W_HUNDREDS) - 2}
            size={96}
            mode="pop"
            accent={{ words: ['clashes.'], color: C.red }}
            exitAt={sec(W_TRACK) - 4}
            exitDir="up"
          />
        </div>
      </div>
    </AbsoluteFill>
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
      <KineticText text="Who fixes which one?" from={sec(W_TRACK) + 2} size={150} mode="pop" stagger={4} accent={{ words: ['which'], color: C.red }} />
    </AbsoluteFill>

    <Captions lines={S.lines} />
    <NarrationTrack lines={S.lines} />
  </AbsoluteFill>
);
