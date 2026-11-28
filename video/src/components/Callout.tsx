import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from '../theme';
import type { Box } from '../timing';
import { useProjector } from './BrowserFrame';

type Side = 'top' | 'bottom' | 'left' | 'right';

type Props = {
  text: React.ReactNode;
  /** Target in source-recording pixels. */
  box: Box;
  from: number;
  to?: number;
  /** Where the pill sits relative to the target. */
  side?: Side;
  distance?: number;
  /** Shift the pill along the side (px). */
  shift?: number;
  /** Draw a glowing outline around the target box. */
  outline?: boolean;
};

/** Blue pill label with an animated line pointing at a UI element inside a BrowserFrame. */
export const Callout: React.FC<Props> = ({ text, box, from, to, side = 'top', distance = 110, shift = 0, outline = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { toLocal } = useProjector();
  if (frame < from) return null;

  const enter = spring({ frame: frame - from, fps, config: { damping: 14, stiffness: 180 } });
  const out = to === undefined ? 0 : spring({ frame: frame - to, fps, config: { damping: 200, stiffness: 240 } });
  if (out > 0.99) return null;
  const draw = interpolate(frame - from, [2, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const a = toLocal(box.x, box.y);
  const b = toLocal(box.x + box.w, box.y + box.h);
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  const anchor =
    side === 'top' ? { x: cx, y: a.y } : side === 'bottom' ? { x: cx, y: b.y } : side === 'left' ? { x: a.x, y: cy } : { x: b.x, y: cy };
  const dir = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[side];
  const along = side === 'top' || side === 'bottom' ? [1, 0] : [0, 1];
  const pill = {
    x: anchor.x + dir[0] * distance + along[0] * shift,
    y: anchor.y + dir[1] * distance + along[1] * shift,
  };
  const lineEnd = { x: pill.x + (anchor.x - pill.x) * draw, y: pill.y + (anchor.y - pill.y) * draw };
  const transformPill =
    side === 'top'
      ? 'translate(-50%, -100%)'
      : side === 'bottom'
        ? 'translate(-50%, 0)'
        : side === 'left'
          ? 'translate(-100%, -50%)'
          : 'translate(0, -50%)';

  return (
    <div style={{ position: 'absolute', inset: 0, opacity: 1 - out, pointerEvents: 'none' }}>
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}>
        {outline ? (
          <rect
            x={a.x - 6}
            y={a.y - 6}
            width={b.x - a.x + 12}
            height={b.y - a.y + 12}
            rx={12}
            fill="rgba(38,132,255,0.08)"
            stroke={C.blue}
            strokeWidth={4}
            opacity={draw}
            style={{ filter: `drop-shadow(0 0 12px ${C.blue})` }}
          />
        ) : null}
        <line x1={pill.x} y1={pill.y} x2={lineEnd.x} y2={lineEnd.y} stroke={C.blue} strokeWidth={4} strokeLinecap="round" />
        <circle cx={anchor.x} cy={anchor.y} r={9 * draw} fill={C.blue} stroke={C.white} strokeWidth={3} />
      </svg>
      <div
        style={{
          position: 'absolute',
          left: pill.x,
          top: pill.y,
          transform: `${transformPill} scale(${interpolate(enter, [0, 1], [0.5, 1])})`,
          opacity: Math.min(1, enter * 2),
          background: C.blue,
          color: C.white,
          fontFamily,
          fontWeight: 800,
          fontSize: 34,
          letterSpacing: '-0.02em',
          padding: '12px 26px',
          borderRadius: 999,
          whiteSpace: 'nowrap',
          boxShadow: '0 16px 40px rgba(38,132,255,0.45), 0 4px 12px rgba(0,0,0,0.25)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}
      >
        {text}
      </div>
    </div>
  );
};
