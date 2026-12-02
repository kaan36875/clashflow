import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { Captions } from '../components/Captions';
import { KineticText } from '../components/KineticText';
import { Logo } from '../components/Logo';
import { NarrationTrack } from '../components/Narration';
import { SCENE_PLANS, scheduleScene } from '../schedule';
import { C, fontFamily, headline, sec } from '../theme';
import { wordStart } from '../wordTiming';

export const SCENE1 = scheduleScene(SCENE_PLANS[1]);

const S = SCENE1;
const F11 = S.startOf('1.1');
const F12 = S.startOf('1.2');
const F13 = S.startOf('1.3');
const AT_BCF = F11 + sec(wordStart(S.line('1.1').n, 'BCF'));
const AT_SCREENSHOTS = F13 + sec(wordStart(S.line('1.3').n, 'screenshots'));
const AT_SPREADSHEETS = F13 + sec(wordStart(S.line('1.3').n, 'spreadsheets'));
// Held a beat after the voice so "Issue lists → Excel" stays readable (≥ 1.5 s).
const AT_WHO = S.endOf('1.3') + sec(0.85);

/** Frame of the "Who has this clash?" still used for review. */
export const SCENE1_WHO_STILL = S.durationInFrames - 8;
export const SCENE1_LOGO_STILL = 40;

const Arrow: React.FC<{ from: number; width: number }> = ({ from, width }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame - from, [0, 9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const len = width - 24;
  return (
    <svg width={width} height={44} viewBox={`0 0 ${width} 44`} style={{ overflow: 'visible' }}>
      <line x1={4} y1={22} x2={4 + len * p} y2={22} stroke={C.red} strokeWidth={8} strokeLinecap="round" />
      <path
        d={`M ${len - 14} 6 L ${len + 6} 22 L ${len - 14} 38`}
        fill="none"
        stroke={C.red}
        strokeWidth={8}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={p > 0.85 ? 1 : 0}
      />
    </svg>
  );
};

/** "Clash screenshots → slides" style line that whips in from the right. */
const PainLine: React.FC<{ left: string; right: string; from: number; exitAt: number }> = ({ left, right, from, exitAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const s = spring({ frame: frame - from, fps, config: { damping: 18, stiffness: 210 } });
  const e = spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 280 } });
  const x = (1 - s) * 900;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 34,
        ...headline(96),
        transform: `translateX(${x}px) translateY(${-e * 140}px) skewX(${(1 - s) * -12}deg)`,
        opacity: Math.min(1, s * 1.6) * (1 - e),
        filter: `blur(${(1 - s) * 16 + e * 12}px)`,
      }}
    >
      <span>{left}</span>
      <Arrow from={from + 6} width={130} />
      <span style={{ color: C.red }}>{right}</span>
    </div>
  );
};

/** Attachment chip that drops in: the BCF file reduced to "just another attachment". */
const AttachmentChip: React.FC<{ from: number; exitAt: number }> = ({ from, exitAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const s = spring({ frame: frame - from, fps, config: { damping: 10, stiffness: 140, mass: 0.8 } });
  const e = spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 280 } });
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 22,
        padding: '22px 34px',
        borderRadius: 22,
        background: 'rgba(255,255,255,0.96)',
        boxShadow: '0 30px 80px rgba(0,0,0,0.45)',
        fontFamily,
        transform: `translateY(${(1 - s) * -420 - e * 160}px) rotate(${(1 - s) * -14 + 3}deg)`,
        opacity: 1 - e,
        filter: e > 0.01 ? `blur(${e * 12}px)` : undefined,
      }}
    >
      <svg width={54} height={54} viewBox="0 0 24 24" fill="none" stroke={C.slate} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 40, fontWeight: 700, color: C.navy, letterSpacing: '-0.02em' }}>round-1.bcfzip</span>
        <span style={{ fontSize: 26, fontWeight: 500, color: C.slate }}>Attachment</span>
      </div>
    </div>
  );
};

/** "Who has this clash?" with a red ring drawn around "clash?". */
const WhoHasThisClash: React.FC<{ from: number }> = ({ from }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const pop = spring({ frame: frame - from - 8, fps, config: { damping: 10, stiffness: 200, mass: 0.7 } });
  const draw = interpolate(frame - from - 12, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const push = interpolate(frame - from, [0, 60], [1, 1.04], { extrapolateRight: 'clamp' });
  const ringLen = 1500;
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 84, transform: `scale(${push})` }}>
      <KineticText text="Who has this" from={from} size={170} mode="pop" stagger={3} />
      <span
        style={{
          position: 'relative',
          display: 'inline-block',
          ...headline(170),
          color: C.red,
          transform: `scale(${interpolate(pop, [0, 1], [0.3, 1])})`,
          opacity: Math.min(1, pop * 1.5),
        }}
      >
        clash?
        {/* Pixel geometry measured on the rendered word (Inter 800, 170 px: ~490 px wide). */}
        <svg width={660} height={300} viewBox="0 0 660 300" style={{ position: 'absolute', left: -78, top: -58, overflow: 'visible' }}>
          <ellipse
            cx={330}
            cy={150}
            rx={296}
            ry={128}
            fill="none"
            stroke={C.red}
            strokeWidth={9}
            strokeDasharray={ringLen}
            strokeDashoffset={ringLen * (1 - draw)}
            transform="rotate(-3 330 150)"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </div>
  );
};

export const Scene1: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoExit = spring({ frame: frame - (F11 - 8), fps, config: { damping: 200, stiffness: 200 } });

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <AnimatedBackground />

      {/* Logo build on navy */}
      {logoExit < 0.99 ? (
        <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
          <div
            style={{
              transform: `translateY(${-logoExit * 220}px) scale(${1 - logoExit * 0.6})`,
              opacity: 1 - logoExit,
              filter: logoExit > 0.01 ? `blur(${logoExit * 10}px)` : undefined,
            }}
          >
            <Logo size={280} animateFrom={4} />
          </div>
        </AbsoluteFill>
      ) : null}

      {/* 1.1 – Every week, the model clashes. / BCF is open. */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 120 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 46 }}>
          <KineticText
            text="Every week, the model clashes."
            from={F11}
            size={136}
            accent={{ words: ['clashes.'], color: C.red }}
            exitAt={F12 - 5}
            exitDir="left"
            style={{ maxWidth: 1500 }}
          />
          <KineticText
            text="BCF is open."
            from={AT_BCF}
            size={78}
            mode="mask"
            color={C.sky}
            accent={{ words: ['open.'], color: C.blue }}
            exitAt={F12 - 5}
            exitDir="left"
          />
        </div>
      </AbsoluteFill>

      {/* 1.2 – Jira treats it as an attachment. */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 120 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 70 }}>
          <AttachmentChip from={F12 + 4} exitAt={F13 - 5} />
          <KineticText
            text="Jira treats it as an attachment."
            from={F12}
            size={118}
            mode="blur"
            accent={{ words: ['attachment.'], color: C.red }}
            exitAt={F13 - 5}
            exitDir="up"
            style={{ maxWidth: 1600 }}
          />
        </div>
      </AbsoluteFill>

      {/* 1.3 – screenshots → slides, issue lists → Excel */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'flex-start', paddingLeft: 260, paddingBottom: 120 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 40 }}>
          <KineticText
            text="COORDINATION MEETINGS"
            from={F13}
            size={34}
            weight={700}
            mode="mask"
            stagger={2}
            color={C.slate}
            align="left"
            exitAt={AT_WHO - 4}
            exitDir="up"
            style={{ letterSpacing: '0.18em' }}
          />
          <PainLine left="Clash screenshots" right="slides" from={AT_SCREENSHOTS} exitAt={AT_WHO - 4} />
          <PainLine left="Issue lists" right="Excel" from={AT_SPREADSHEETS} exitAt={AT_WHO - 2} />
        </div>
      </AbsoluteFill>

      {/* End beat */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 100 }}>
        <WhoHasThisClash from={AT_WHO} />
      </AbsoluteFill>

      <Captions lines={S.lines} />
      <NarrationTrack lines={S.lines} />
    </AbsoluteFill>
  );
};
