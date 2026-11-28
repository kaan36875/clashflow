import type { TransitionPresentation, TransitionPresentationComponentProps } from '@remotion/transitions';
import React from 'react';
import { AbsoluteFill, interpolate } from 'remotion';
import { C } from './theme';

type NoProps = Record<string, never>;

/** Camera flies through: outgoing scene rushes past and blurs, incoming scene settles from slightly enlarged (no visible edges). */
const ZoomThrough: React.FC<TransitionPresentationComponentProps<NoProps>> = ({ children, presentationDirection, presentationProgress: p }) => {
  const exiting = presentationDirection === 'exiting';
  const scale = exiting ? interpolate(p, [0, 1], [1, 2.2]) : interpolate(p, [0, 1], [1.35, 1]);
  const opacity = exiting ? interpolate(p, [0, 0.7], [1, 0], { extrapolateRight: 'clamp' }) : interpolate(p, [0.15, 0.6], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const blur = exiting ? p * 18 : (1 - p) * 16;
  return <AbsoluteFill style={{ transform: `scale(${scale})`, opacity, filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** Fast horizontal whip pan with motion blur. */
const WhipPan: React.FC<TransitionPresentationComponentProps<NoProps>> = ({ children, presentationDirection, presentationProgress: p }) => {
  const exiting = presentationDirection === 'exiting';
  const x = exiting ? -p * 1920 : (1 - p) * 1920;
  const blur = Math.sin(p * Math.PI) * 28;
  return <AbsoluteFill style={{ transform: `translateX(${x}px) skewX(${(exiting ? -1 : 1) * Math.sin(p * Math.PI) * -6}deg)`, filter: `blur(${blur}px)` }}>{children}</AbsoluteFill>;
};

/** Blue light band sweeps diagonally across and reveals the next scene behind it. */
const LightSweep: React.FC<TransitionPresentationComponentProps<NoProps>> = ({ children, presentationDirection, presentationProgress: p }) => {
  if (presentationDirection === 'exiting') return <AbsoluteFill>{children}</AbsoluteFill>;
  const edge = interpolate(p, [0, 1], [-30, 130]);
  const mask = `linear-gradient(110deg, black ${edge - 18}%, transparent ${edge}%)`;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ maskImage: mask, WebkitMaskImage: mask }}>{children}</AbsoluteFill>
      <AbsoluteFill
        style={{
          background: `linear-gradient(110deg, transparent ${edge - 26}%, ${C.blue}AA ${edge - 10}%, #E9F2FFEE ${edge - 3}%, ${C.blue}99 ${edge + 2}%, transparent ${edge + 14}%)`,
          mixBlendMode: 'screen',
        }}
      />
    </AbsoluteFill>
  );
};

export const zoomThrough = (): TransitionPresentation<NoProps> => ({ component: ZoomThrough, props: {} });
export const whipPan = (): TransitionPresentation<NoProps> => ({ component: WhipPan, props: {} });
export const lightSweep = (): TransitionPresentation<NoProps> => ({ component: LightSweep, props: {} });
