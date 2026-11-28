import React from 'react';
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from '../theme';

type Props = {
  value: number;
  from: number;
  /** Frames the count-up takes. */
  duration?: number;
  size?: number;
  color?: string;
  label?: string;
  labelColor?: string;
  /** Glass card behind the number. */
  card?: boolean;
  exitAt?: number;
  style?: React.CSSProperties;
};

/** Number that pops in and counts up to its value, with an optional label under it. */
export const Counter: React.FC<Props> = ({
  value,
  from,
  duration = 18,
  size = 140,
  color = C.white,
  label,
  labelColor = C.sky,
  card = false,
  exitAt,
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const pop = spring({ frame: frame - from, fps, config: { damping: 12, stiffness: 180, mass: 0.7 } });
  const e = exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 240 } });
  const n = Math.round(
    interpolate(frame - from, [0, duration], [0, value], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) }),
  );
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        padding: card ? '26px 44px 28px' : 0,
        borderRadius: 32,
        background: card ? 'linear-gradient(180deg, rgba(23,43,77,0.92), rgba(10,22,48,0.92))' : undefined,
        boxShadow: card ? '0 30px 80px rgba(0,0,0,0.5), inset 0 0 0 1.5px rgba(255,255,255,0.14)' : undefined,
        transform: `translateY(${(1 - pop) * 80 - e * 100}px) scale(${interpolate(pop, [0, 1], [0.6, 1])})`,
        opacity: Math.min(1, pop * 1.6) * (1 - e),
        fontFamily,
        ...style,
      }}
    >
      <span style={{ fontWeight: 800, fontSize: size, lineHeight: 1, letterSpacing: '-0.05em', color, fontVariantNumeric: 'tabular-nums' }}>{n}</span>
      {label ? (
        <span style={{ marginTop: size * 0.12, fontWeight: 700, fontSize: size * 0.26, letterSpacing: '-0.01em', color: labelColor }}>{label}</span>
      ) : null}
    </div>
  );
};
