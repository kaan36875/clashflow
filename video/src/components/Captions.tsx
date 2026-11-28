import React, { useMemo } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import type { PlacedLine } from '../schedule';
import { C, FPS, fontFamily } from '../theme';
import { timeWords, type TimedWord } from '../wordTiming';

const FONT_SIZE = 38;
/** Character budget per caption page; ~2 lines at 38 px inside a 1400 px pill. */
const PAGE_CHARS = 92;
const MIN_BREAK_CHARS = 40;

type Page = { words: TimedWord[]; start: number; end: number };

const paginate = (words: TimedWord[]): Page[] => {
  const pages: TimedWord[][] = [];
  let cur: TimedWord[] = [];
  let len = 0;
  let lastBreak = -1;
  for (const w of words) {
    if (cur.length && len + 1 + w.text.length > PAGE_CHARS) {
      // Prefer breaking after punctuation if the page is reasonably full.
      if (lastBreak >= 0) {
        pages.push(cur.slice(0, lastBreak + 1));
        cur = cur.slice(lastBreak + 1);
      } else {
        pages.push(cur);
        cur = [];
      }
      len = cur.reduce((a, x) => a + x.text.length + 1, 0);
      lastBreak = -1;
    }
    cur.push(w);
    len += w.text.length + 1;
    if (/[,.:;!?]$/.test(w.text) && len >= MIN_BREAK_CHARS) lastBreak = cur.length - 1;
  }
  if (cur.length) pages.push(cur);
  return pages.map((p) => ({ words: p, start: p[0].start, end: p[p.length - 1].end }));
};

type Props = {
  lines: PlacedLine[];
  /** Frame offset of the scene that `lines` belong to (for a global caption layer). */
  offset?: number;
};

/** Burned-in captions: bottom center, max 2 lines, current word highlighted. */
export const Captions: React.FC<Props> = ({ lines, offset = 0 }) => {
  const frame = useCurrentFrame();
  const t = (frame - offset) / FPS;
  const prepared = useMemo(() => lines.map((l) => ({ l, pages: paginate(timeWords(l.n)) })), [lines]);

  const active = prepared.find(({ l }) => t >= l.voiceStart - 0.12 && t <= l.voiceEnd + 0.35);
  if (!active) return null;
  const rel = t - active.l.voiceStart;
  const { pages } = active;
  const pageIndex = Math.max(
    0,
    pages.findIndex((p, i) => rel < (pages[i + 1]?.start ?? Infinity) && rel >= (i === 0 ? -Infinity : p.start - 0.05)),
  );
  const page = pages[pageIndex];
  const pageStart = active.l.voiceStart + (pageIndex === 0 ? -0.12 : page.start - 0.05);
  const enter = interpolate(t - pageStart, [0, 0.18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const isLastPage = pageIndex === pages.length - 1;
  const exit = isLastPage
    ? interpolate(t, [active.l.voiceEnd + 0.15, active.l.voiceEnd + 0.35], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    : 1;

  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 54, pointerEvents: 'none' }}>
      <div
        style={{
          maxWidth: 1400,
          padding: '14px 30px 16px',
          borderRadius: 24,
          background: 'rgba(6, 14, 32, 0.72)',
          backdropFilter: 'blur(14px)',
          boxShadow: '0 12px 40px rgba(0,0,0,0.35), inset 0 0 0 1px rgba(255,255,255,0.08)',
          fontFamily,
          fontWeight: 600,
          fontSize: FONT_SIZE,
          lineHeight: 1.3,
          letterSpacing: '-0.01em',
          color: C.white,
          textAlign: 'center',
          opacity: enter * exit,
          transform: `translateY(${(1 - enter) * 14}px)`,
        }}
      >
        {page.words.map((w, i) => {
          const current = rel >= w.start && rel < w.end;
          return (
            <React.Fragment key={i}>
              <span style={{ color: current ? C.blue : C.white }}>{w.text}</span>
              {i < page.words.length - 1 ? ' ' : ''}
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
