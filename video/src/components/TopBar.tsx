import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, fontFamily } from '../theme';

type Item = { text: string; from: number };

/** Renders text, replacing "→" with an inline SVG arrow (the Inter web subset has no U+2192). */
export const WithArrows: React.FC<{ text: string; size: number; color?: string }> = ({ text, size, color = C.blue }) => {
  const parts = text.split('→');
  return (
    <>
      {parts.map((p, i) => (
        <React.Fragment key={i}>
          {p}
          {i < parts.length - 1 ? (
            <svg width={size * 0.95} height={size * 0.7} viewBox="0 0 38 28" style={{ margin: `0 ${size * 0.12}px`, verticalAlign: 'middle' }}>
              <path d="M2 14h30M22 4l11 10-11 10" fill="none" stroke={color} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
        </React.Fragment>
      ))}
    </>
  );
};

/** Headline above the browser frame. Each new item masks in; the previous one flies up. */
export const TopBar: React.FC<{ items: Item[]; exitAt?: number }> = ({ items, exitAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const exit = exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 200 } });
  return (
    <div
      style={{
        position: 'absolute',
        top: 58,
        left: 0,
        right: 0,
        height: 90,
        display: 'flex',
        justifyContent: 'center',
        opacity: 1 - exit,
      }}
    >
      {items.map((it, i) => {
        const next = items[i + 1];
        if (frame < it.from) return null;
        const s = spring({ frame: frame - it.from, fps, config: { damping: 18, stiffness: 170 } });
        const o = next ? spring({ frame: frame - next.from, fps, config: { damping: 200, stiffness: 260 } }) : 0;
        if (o > 0.99) return null;
        return (
          <div key={i} style={{ position: 'absolute', overflow: 'hidden', paddingBottom: 10 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                fontFamily,
                fontWeight: 800,
                fontSize: 58,
                letterSpacing: '-0.04em',
                color: C.white,
                whiteSpace: 'nowrap',
                transform: `translateY(${(1 - s) * 105 - o * 105}%)`,
                opacity: 1 - o,
              }}
            >
              <div style={{ width: 12, height: 50, borderRadius: 6, background: C.blue, boxShadow: `0 0 24px ${C.blue}` }} />
              <span>
                <WithArrows text={it.text} size={58} />
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
};
