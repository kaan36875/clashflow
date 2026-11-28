import { Video } from '@remotion/media';
import React, { createContext, useContext } from 'react';
import { Freeze, interpolate, Sequence, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { cameraAt, type CamKey, type View } from '../camera';
import type { Segment } from '../retime';
import { C, FPS, fontFamily } from '../theme';
import type { Box } from '../timing';

export const FRAME = {
  /** Width of the visible recording area on screen. */
  width: 1400,
  titleBar: 46,
  left: (1920 - 1400) / 2,
  top: 168,
  radius: 16,
};

type Projector = { toLocal: (x: number, y: number) => { x: number; y: number }; scale: number; area: { w: number; h: number } };

const ProjectorContext = createContext<Projector | null>(null);

/** Maps source-recording pixels to pixels inside the frame's content area (for callouts). */
export const useProjector = (): Projector => {
  const p = useContext(ProjectorContext);
  if (!p) throw new Error('useProjector must be used inside <BrowserFrame>');
  return p;
};

const Recording: React.FC<{ segments: Segment[] }> = ({ segments }) => (
  <>
    {segments.map((s, i) => (
      <Sequence key={i} from={s.from} durationInFrames={s.durationInFrames} premountFor={FPS}>
        {s.freeze ? (
          <Freeze frame={0}>
            <Video src={staticFile(s.file)} trimBefore={Math.round(s.src * FPS)} muted style={{ width: '100%', height: '100%' }} />
          </Freeze>
        ) : (
          <Video
            src={staticFile(s.file)}
            trimBefore={Math.round(s.src * FPS)}
            playbackRate={s.rate}
            muted
            style={{ width: '100%', height: '100%' }}
          />
        )}
      </Sequence>
    ))}
  </>
);

type Props = {
  content: Box;
  segments: Segment[];
  camera: CamKey[];
  /** Frame (within the scene) when the window flies in. */
  enterAt: number;
  exitAt?: number;
  /** Darkens the recording (0..1), e.g. under a big overlay. */
  dim?: number;
  children?: React.ReactNode;
  url?: string;
};

/**
 * Floating rounded browser window on the animated background. Enters with a 3D tilt that
 * settles, then slowly pushes in. The recording inside is cropped to its content area and
 * zoomed by the camera keyframes.
 */
export const BrowserFrame: React.FC<Props> = ({ content, segments, camera, enterAt, exitAt, dim = 0, children, url = 'Jira · BCF Coordination' }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const enter = spring({ frame: frame - enterAt, fps, config: { damping: 16, stiffness: 90, mass: 1 } });
  const exit = exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 200, stiffness: 200 } });
  const push = interpolate(frame, [enterAt + 20, durationInFrames], [1, 1.035], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const areaW = FRAME.width;
  const k = areaW / content.w;
  const areaH = Math.round(content.h * k);
  const view: View = cameraAt(content, camera, frame / FPS);
  const s = k * view.z;
  const tx = areaW / 2 - view.cx * s;
  const ty = areaH / 2 - view.cy * s;
  const projector: Projector = {
    toLocal: (x, y) => ({ x: tx + x * s, y: ty + y * s }),
    scale: s,
    area: { w: areaW, h: areaH },
  };

  if (frame < enterAt - 1) return null;

  return (
    <div
      style={{
        position: 'absolute',
        left: FRAME.left,
        top: FRAME.top,
        width: areaW,
        height: areaH + FRAME.titleBar,
        perspective: 2200,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          transformOrigin: '50% 60%',
          transform: [
            `translateY(${(1 - enter) * 520 - exit * 80}px)`,
            `rotateX(${(1 - enter) * 26}deg)`,
            `rotateY(${(1 - enter) * -10}deg)`,
            `scale(${interpolate(enter, [0, 1], [0.82, 1]) * push * (1 - exit * 0.15)})`,
          ].join(' '),
          opacity: Math.min(1, enter * 2) * (1 - exit),
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: FRAME.radius,
            overflow: 'hidden',
            background: C.white,
            boxShadow: '0 50px 120px rgba(2,8,22,0.6), 0 18px 40px rgba(2,8,22,0.35), 0 0 0 1px rgba(255,255,255,0.12)',
          }}
        >
          {/* Title bar */}
          <div
            style={{
              height: FRAME.titleBar,
              background: 'linear-gradient(180deg, #F4F5F7, #EBECF0)',
              borderBottom: '1px solid #DFE1E6',
              display: 'flex',
              alignItems: 'center',
              padding: '0 18px',
              gap: 9,
            }}
          >
            {['#FF5F57', '#FEBC2E', '#28C840'].map((c) => (
              <div key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
            ))}
            <div
              style={{
                marginLeft: 22,
                flex: 1,
                maxWidth: 560,
                height: 28,
                borderRadius: 8,
                background: C.white,
                border: '1px solid #DFE1E6',
                display: 'flex',
                alignItems: 'center',
                padding: '0 12px',
                fontFamily,
                fontSize: 15,
                fontWeight: 500,
                color: C.slate,
              }}
            >
              {url}
            </div>
          </div>
          {/* Recording */}
          <div style={{ position: 'relative', width: areaW, height: areaH, overflow: 'hidden', background: C.white }}>
            <div
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 1920,
                height: 1080,
                transformOrigin: '0 0',
                transform: `translate(${tx}px, ${ty}px) scale(${s})`,
              }}
            >
              <Recording segments={segments} />
            </div>
            {dim > 0 ? <div style={{ position: 'absolute', inset: 0, background: `rgba(10,22,48,${dim})` }} /> : null}
          </div>
        </div>
        {/* Overlay in content coordinates (not clipped) */}
        <div style={{ position: 'absolute', left: 0, top: FRAME.titleBar, width: areaW, height: areaH }}>
          <ProjectorContext.Provider value={projector}>{children}</ProjectorContext.Provider>
        </div>
      </div>
    </div>
  );
};
