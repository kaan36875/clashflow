import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { AnimatedBackground } from '../components/AnimatedBackground';
import { Captions } from '../components/Captions';
import { KineticText } from '../components/KineticText';
import { Logo } from '../components/Logo';
import { NarrationTrack } from '../components/Narration';
import { SCENE_PLANS, scheduleScene } from '../schedule';
import { C, fontFamily, sec } from '../theme';
import { wordStart } from '../wordTiming';

export const SCENE8 = scheduleScene(SCENE_PLANS[8]);

const S = SCENE8;
const F81 = S.startOf('8.1');
const AT_RUNS = F81 + sec(wordStart(S.line('8.1').n, 'runs'));
const F82 = S.startOf('8.2');
const F83 = S.startOf('8.3');

export const SCENE8_OUTRO_STILL = S.durationInFrames - 20;

type IconKind = 'cube' | 'cloud' | 'shield';

const Icon: React.FC<{ kind: IconKind }> = ({ kind }) => {
  const common = { fill: 'none', stroke: C.white, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg width={40} height={40} viewBox="0 0 24 24">
      {kind === 'cube' ? (
        <>
          <path {...common} d="M12 2l9 5v10l-9 5-9-5V7z" />
          <path {...common} d="M3 7l9 5 9-5M12 12v10" />
        </>
      ) : kind === 'cloud' ? (
        <path {...common} d="M7 18h10a4 4 0 00.6-7.95A6 6 0 006.2 9.1 4.5 4.5 0 007 18z" />
      ) : (
        <>
          <path {...common} d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z" />
          <rect {...common} x="9" y="10.5" width="6" height="5" rx="1" />
          <path {...common} d="M10 10.5V9a2 2 0 014 0v1.5" />
        </>
      )}
    </svg>
  );
};

const Badge: React.FC<{ text: string; icon: IconKind; from: number; exitAt: number; index: number }> = ({ text, icon, from, exitAt, index }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const s = spring({ frame: frame - from, fps, config: { damping: 12, stiffness: 170, mass: 0.7 } });
  const e = spring({ frame: frame - exitAt - index * 2, fps, config: { damping: 200, stiffness: 240 } });
  const float = Math.sin((frame - from) / 22 + index) * 5;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 22,
        padding: '20px 38px 20px 20px',
        borderRadius: 999,
        background: 'linear-gradient(180deg, rgba(255,255,255,0.14), rgba(255,255,255,0.06))',
        boxShadow: '0 24px 70px rgba(2,8,20,0.45), inset 0 0 0 1.5px rgba(255,255,255,0.22)',
        backdropFilter: 'blur(12px)',
        fontFamily,
        fontWeight: 800,
        fontSize: 46,
        letterSpacing: '-0.03em',
        color: C.white,
        whiteSpace: 'nowrap',
        transform: `translateY(${(1 - s) * 120 + float - e * 120}px) scale(${interpolate(s, [0, 1], [0.6, 1]) * (1 - e * 0.3)})`,
        opacity: Math.min(1, s * 1.6) * (1 - e),
        filter: (1 - s) * 12 + e * 14 > 0.3 ? `blur(${(1 - s) * 12 + e * 14}px)` : undefined,
      }}
    >
      <div
        style={{
          width: 72,
          height: 72,
          borderRadius: 999,
          background: C.blue,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: `0 0 30px ${C.blue}88`,
        }}
      >
        <Icon kind={icon} />
      </div>
      {text}
    </div>
  );
};

/** Diagonal light sweep over the end card. */
const LightSweep: React.FC<{ from: number }> = ({ from }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame - from, [0, 26], [-0.4, 1.4], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  if (p <= -0.4 || p >= 1.4) return null;
  return (
    <AbsoluteFill
      style={{
        background: `linear-gradient(105deg, transparent ${p * 100 - 12}%, rgba(255,255,255,0.16) ${p * 100}%, transparent ${p * 100 + 12}%)`,
        mixBlendMode: 'screen',
        pointerEvents: 'none',
      }}
    />
  );
};

export const Scene8: React.FC = () => {
  const frame = useCurrentFrame();
  const badgesExit = F83 - 8;
  const endPush = interpolate(frame, [F83, S.durationInFrames], [1, 1.05], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ fontFamily }}>
      <AnimatedBackground />

      {/* 8.1–8.2: three badges */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 110 }}>
        <div style={{ display: 'flex', gap: 34, alignItems: 'center' }}>
          <Badge text="Built on Forge" icon="cube" from={F81} exitAt={badgesExit} index={0} />
          <Badge text="Runs on Atlassian" icon="cloud" from={AT_RUNS} exitAt={badgesExit} index={1} />
          <Badge text="No data leaves your site" icon="shield" from={F82} exitAt={badgesExit} index={2} />
        </div>
      </AbsoluteFill>

      {/* 8.3: end card */}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', paddingBottom: 90 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${endPush})` }}>
          {frame >= F83 - 4 ? <Logo size={190} animateFrom={F83 - 4} /> : null}
          <div style={{ height: 34 }} />
          <KineticText text="Clashflow" from={F83 + 12} size={164} mode="mask" />
          <div style={{ height: 22 }} />
          <KineticText text="BIM coordination, tracked in Jira" from={F83 + 22} size={56} weight={600} color={C.sky} stagger={2} />
          <div style={{ height: 70 }} />
          <KineticText
            text="Codegeist 2026 · Apps for Specialized Industries"
            from={F83 + 40}
            size={28}
            weight={600}
            mode="blur"
            stagger={1}
            color={C.slate}
            style={{ letterSpacing: '0.01em' }}
          />
        </div>
      </AbsoluteFill>
      <LightSweep from={F83 + 46} />

      <Captions lines={S.lines} />
      <NarrationTrack lines={S.lines} />
    </AbsoluteFill>
  );
};
