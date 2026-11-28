import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from '../theme';

type Props = {
  text: string;
  from: number;
  to: number;
  /** Frames to type the whole text. */
  typeFrames?: number;
  style?: React.CSSProperties;
};

/** Large chat bubble overlay: pops in, types the question, then flies toward the chat panel. */
export const ChatBubble: React.FC<Props> = ({ text, from, to, typeFrames = 20, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const s = spring({ frame: frame - from, fps, config: { damping: 13, stiffness: 170, mass: 0.7 } });
  const out = spring({ frame: frame - to, fps, config: { damping: 200, stiffness: 220 } });
  if (out > 0.99) return null;
  const chars = Math.round(interpolate(frame - from - 4, [0, typeFrames], [0, text.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  const typing = chars < text.length;
  const caret = typing || Math.floor((frame - from) / 8) % 2 === 0;
  return (
    <div
      style={{
        position: 'absolute',
        maxWidth: 980,
        padding: '30px 42px',
        borderRadius: '40px 40px 10px 40px',
        background: C.white,
        color: C.navy,
        fontFamily,
        fontWeight: 700,
        fontSize: 54,
        lineHeight: 1.18,
        letterSpacing: '-0.025em',
        boxShadow: '0 40px 100px rgba(2,8,22,0.55), 0 0 0 6px rgba(38,132,255,0.35)',
        transformOrigin: '100% 100%',
        transform: `translate(${out * 260}px, ${(1 - s) * 60 + out * 160}px) scale(${interpolate(s, [0, 1], [0.5, 1]) * (1 - out * 0.6)})`,
        opacity: Math.min(1, s * 1.8) * (1 - out),
        ...style,
      }}
    >
      {text.slice(0, chars)}
      <span style={{ display: 'inline-block', width: 4, height: 50, marginLeft: 4, background: C.blue, verticalAlign: '-6px', opacity: caret ? 1 : 0 }} />
    </div>
  );
};
