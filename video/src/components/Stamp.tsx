import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from '../theme';

type Props = {
  text: string;
  from: number;
  color?: string;
  size?: number;
  rotate?: number;
  /** Solid white fill for stamps placed over light UI. */
  onLight?: boolean;
  style?: React.CSSProperties;
};

/** Rubber-stamp label that slams in (scale down from large, slight overshoot and shake). */
export const Stamp: React.FC<Props> = ({ text, from, color = C.blue, size = 64, rotate = -7, onLight = false, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - from;
  if (f < 0) return null;
  const s = spring({ frame: f, fps, config: { damping: 12, stiffness: 260, mass: 0.6 } });
  const scale = interpolate(s, [0, 1], [2.6, 1]);
  const shake = f > 3 && f < 12 ? Math.sin(f * 3) * (12 - f) * 0.5 : 0;
  return (
    <div
      style={{
        display: 'inline-block',
        transform: `rotate(${rotate}deg) scale(${scale}) translateX(${shake}px)`,
        opacity: Math.min(1, s * 2),
        border: `${size * 0.09}px solid ${color}`,
        borderRadius: size * 0.28,
        padding: `${size * 0.16}px ${size * 0.42}px`,
        color,
        fontFamily,
        fontWeight: 800,
        fontSize: size,
        letterSpacing: '-0.02em',
        textTransform: 'uppercase',
        background: onLight ? C.white : 'rgba(10,22,48,0.55)',
        boxShadow: `0 0 0 ${size * 0.05}px rgba(255,255,255,0.06), 0 20px 60px rgba(0,0,0,0.35)`,
        whiteSpace: 'nowrap',
        ...style,
      }}
    >
      {text}
    </div>
  );
};
