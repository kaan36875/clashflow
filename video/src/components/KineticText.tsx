import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { C, headline } from '../theme';

export type KineticMode = 'stagger' | 'mask' | 'blur' | 'pop';
export type ExitDir = 'left' | 'right' | 'up' | 'down' | 'zoom';

type Props = {
  text: string;
  /** Frame (relative to parent sequence) when the first word enters. */
  from: number;
  size?: number;
  mode?: KineticMode;
  /** Frames between words. */
  stagger?: number;
  /** Words (case-insensitive, punctuation ignored) drawn in a different color. */
  accent?: { words: string[]; color: string };
  color?: string;
  weight?: number;
  /** Frame when the text flies out. */
  exitAt?: number;
  exitDir?: ExitDir;
  align?: 'left' | 'center';
  style?: React.CSSProperties;
};

const norm = (w: string): string => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

/** Headline whose words enter one by one (spring), with optional mask/blur/pop styles and a quick fly-out. */
export const KineticText: React.FC<Props> = ({
  text,
  from,
  size = 110,
  mode = 'stagger',
  stagger = 3,
  accent,
  color = C.white,
  weight = 800,
  exitAt,
  exitDir = 'left',
  align = 'center',
  style,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const words = text.split(' ');
  const accentSet = new Set((accent?.words ?? []).map(norm));

  const exit = exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 260 } });
  const exitTransform = (() => {
    const d = exit;
    switch (exitDir) {
      case 'left':
        return `translateX(${-d * 260}px)`;
      case 'right':
        return `translateX(${d * 260}px)`;
      case 'up':
        return `translateY(${-d * 160}px)`;
      case 'down':
        return `translateY(${d * 160}px)`;
      case 'zoom':
        return `scale(${1 + d * 0.6})`;
    }
  })();

  if (frame < from - 1) return null;

  return (
    <div
      style={{
        ...headline(size),
        // Tight tracking for big headlines, gentler for sub-lines.
        letterSpacing: size >= 90 ? '-0.045em' : size >= 50 ? '-0.025em' : '-0.01em',
        fontWeight: weight,
        color,
        textAlign: align,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: align === 'center' ? 'center' : 'flex-start',
        columnGap: size * 0.26,
        rowGap: size * 0.02,
        transform: exitTransform,
        opacity: 1 - exit,
        filter: exit > 0.01 ? `blur(${exit * 14}px)` : undefined,
        ...style,
      }}
    >
      {words.map((w, i) => {
        const local = frame - from - i * stagger;
        const pop = mode === 'pop';
        const s = spring({
          frame: local,
          fps,
          config: pop ? { damping: 11, stiffness: 180, mass: 0.7 } : { damping: 20, stiffness: 170 },
        });
        const wordColor = accentSet.has(norm(w)) ? accent?.color : undefined;
        const inner: React.CSSProperties = { display: 'inline-block', color: wordColor };
        if (mode === 'mask') {
          return (
            <span key={i} style={{ display: 'inline-block', overflow: 'hidden', paddingBottom: size * 0.12, marginBottom: -size * 0.12 }}>
              <span style={{ ...inner, transform: `translateY(${(1 - s) * 110}%)` }}>{w}</span>
            </span>
          );
        }
        const blur = mode === 'blur' ? interpolate(s, [0, 1], [18, 0]) : interpolate(s, [0, 1], [8, 0]);
        const transform =
          mode === 'pop'
            ? `scale(${interpolate(s, [0, 1], [0.3, 1])})`
            : mode === 'blur'
              ? `scale(${interpolate(s, [0, 1], [1.15, 1])})`
              : `translateY(${(1 - s) * size * 0.5}px)`;
        return (
          <span
            key={i}
            style={{ ...inner, opacity: Math.min(1, s * 1.4), transform, filter: blur > 0.2 ? `blur(${blur}px)` : undefined }}
          >
            {w}
          </span>
        );
      })}
    </div>
  );
};
