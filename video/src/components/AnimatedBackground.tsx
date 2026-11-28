import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { C, FPS } from '../theme';

type Blob = { x: number; y: number; size: number; color: string; speed: number; phase: number; amp: number; opacity: number };

const BLOBS: Blob[] = [
  { x: 1150, y: -250, size: 1100, color: C.blue, speed: 0.11, phase: 0, amp: 140, opacity: 0.55 },
  { x: -350, y: 450, size: 1000, color: '#1B4A9C', speed: 0.08, phase: 2, amp: 160, opacity: 0.7 },
  { x: 700, y: 650, size: 800, color: '#3D8BFF', speed: 0.14, phase: 4, amp: 120, opacity: 0.25 },
];

/** Navy → blue gradient with slow soft blobs and a subtle drifting grid. Never flat. */
export const AnimatedBackground: React.FC<{ dim?: number }> = ({ dim = 0 }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const angle = 140 + Math.sin(t * 0.12) * 18;
  return (
    <AbsoluteFill style={{ background: `linear-gradient(${angle}deg, ${C.ink} 0%, ${C.navy} 45%, #1A4590 100%)`, overflow: 'hidden' }}>
      {BLOBS.map((b, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: b.x + Math.sin(t * b.speed + b.phase) * b.amp,
            top: b.y + Math.cos(t * b.speed * 0.8 + b.phase) * b.amp,
            width: b.size,
            height: b.size,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${b.color} 0%, transparent 65%)`,
            opacity: b.opacity,
            filter: 'blur(30px)',
          }}
        />
      ))}
      <AbsoluteFill
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '96px 96px',
          backgroundPosition: `${t * 8}px ${t * 5}px`,
          maskImage: 'radial-gradient(ellipse at 50% 45%, black 20%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at 50% 45%, black 20%, transparent 75%)',
        }}
      />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, transparent 45%, rgba(5,12,28,${0.55 + dim}) 100%)` }} />
    </AbsoluteFill>
  );
};
