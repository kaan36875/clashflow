import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from '../theme';

type Props = {
  size: number;
  /** Play the build animation starting at this frame (relative to the parent sequence). Omit for a static logo. */
  animateFrom?: number;
  style?: React.CSSProperties;
};

// Geometry follows the app icon (static/public/icon.svg), placed on a white rounded square.
// viewBox 0..100; icon 24-unit grid mapped to 70 units, offset 15.
const K = 70 / 24;
const o = 15;
const H_BAR = { x: o + 2 * K, y: o + 9 * K, w: 20 * K, h: 6 * K, r: 1.6 * K };
const V_BAR = { x: o + 9 * K, y: o + 2 * K, w: 6 * K, h: 20 * K, r: 1.6 * K };
const RING_R = 4.2 * K;
const RING_W = 2 * K;

/**
 * Clashflow logo. Animated version: the square pops in, the gray and blue bars slide in
 * and collide, the red ring snaps on with one outward pulse.
 */
export const Logo: React.FC<Props> = ({ size, animateFrom, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const animated = animateFrom !== undefined;
  const f = animated ? frame - animateFrom : 1000;

  const square = spring({ frame: f, fps, config: { damping: 14, mass: 0.7 } });
  const hBar = spring({ frame: f - 5, fps, config: { damping: 18, stiffness: 160 } });
  const vBar = spring({ frame: f - 5, fps, config: { damping: 18, stiffness: 160 } });
  const impact = 17; // frame where the bars meet
  const ring = spring({ frame: f - impact, fps, config: { damping: 9, stiffness: 220, mass: 0.6 } });
  const pulse = interpolate(f - impact, [0, 22], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const shake = f >= impact && f < impact + 8 ? Math.sin((f - impact) * 2.4) * (1 - (f - impact) / 8) * 1.6 : 0;

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible', ...style }}>
      <defs>
        <filter id="logo-shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#020814" floodOpacity="0.35" />
        </filter>
      </defs>
      <g
        style={{
          transformOrigin: '50px 50px',
          transform: `scale(${animated ? square : 1}) translate(${shake}px, 0)`,
        }}
      >
        <rect x="2" y="2" width="96" height="96" rx="22" fill={C.white} filter="url(#logo-shadow)" />
        <rect
          x={H_BAR.x}
          y={H_BAR.y}
          width={H_BAR.w}
          height={H_BAR.h}
          rx={H_BAR.r}
          fill={C.slate}
          transform={`translate(${(1 - hBar) * -70} 0)`}
          opacity={animated ? Math.min(1, hBar * 3) : 1}
        />
        <rect
          x={V_BAR.x}
          y={V_BAR.y}
          width={V_BAR.w}
          height={V_BAR.h}
          rx={V_BAR.r}
          fill={C.blue}
          transform={`translate(0 ${(1 - vBar) * -70})`}
          opacity={animated ? Math.min(1, vBar * 3) : 1}
        />
        {animated && pulse > 0 && pulse < 1 ? (
          <circle cx="50" cy="50" r={RING_R * (1 + pulse * 2.6)} fill="none" stroke={C.red} strokeWidth={RING_W * (1 - pulse)} opacity={1 - pulse} />
        ) : null}
        <g style={{ transformOrigin: '50px 50px', transform: `scale(${animated ? ring : 1})` }}>
          <circle cx="50" cy="50" r={RING_R} fill={C.white} stroke={C.red} strokeWidth={RING_W} />
          <circle cx="50" cy="50" r={RING_R * 0.38} fill={C.blue} />
        </g>
      </g>
    </svg>
  );
};
