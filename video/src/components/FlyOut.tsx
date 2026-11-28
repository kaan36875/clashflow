import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';

type Props = {
  /** Frame when the element pops in (omit to show immediately). */
  from?: number;
  exitAt?: number;
  dir?: 'up' | 'down' | 'left' | 'right';
  children: React.ReactNode;
  style?: React.CSSProperties;
};

/** Pops any element in and makes it fly out with a blur, matching KineticText. */
export const FlyOut: React.FC<Props> = ({ from, exitAt, dir = 'up', children, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (from !== undefined && frame < from) return null;
  const s = from === undefined ? 1 : spring({ frame: frame - from, fps, config: { damping: 13, stiffness: 180, mass: 0.7 } });
  const e = exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 260 } });
  if (e > 0.995) return null;
  const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
  return (
    <div
      style={{
        transform: `translate(${d[0] * e * 220}px, ${d[1] * e * 160 + (1 - s) * 60}px) scale(${0.6 + 0.4 * s})`,
        opacity: Math.min(1, s * 1.6) * (1 - e),
        filter: e > 0.01 ? `blur(${e * 14}px)` : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
};
