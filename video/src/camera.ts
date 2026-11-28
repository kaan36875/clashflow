import { Easing, interpolate } from 'remotion';
import type { Box } from './timing';

/** What part of the recording is visible: source point (cx, cy) at the center, magnified by z. */
export type View = { cx: number; cy: number; z: number };

/** Camera keyframe at scene time `t` (seconds). No box = whole recording. */
export type CamKey = { t: number; box?: Box; dur?: number; zoom?: number; pad?: number };

// Above ~2.2 the 1080p recording gets visibly soft on screen.
const MAX_ZOOM = 2.2;

export const fullView = (content: Box): View => ({ cx: content.x + content.w / 2, cy: content.y + content.h / 2, z: 1 });

export const viewForBox = (content: Box, box: Box, pad = 0.78, zoom?: number): View => {
  const z = zoom ?? Math.min(MAX_ZOOM, Math.max(1, Math.min(content.w / box.w, content.h / box.h) * pad));
  return clampView(content, { cx: box.x + box.w / 2, cy: box.y + box.h / 2, z });
};

/** Keeps the view inside the recording's content area (no black letterbox showing). */
export const clampView = (content: Box, v: View): View => {
  const halfW = content.w / (2 * v.z);
  const halfH = content.h / (2 * v.z);
  return {
    z: v.z,
    cx: Math.min(content.x + content.w - halfW, Math.max(content.x + halfW, v.cx)),
    cy: Math.min(content.y + content.h - halfH, Math.max(content.y + halfH, v.cy)),
  };
};

const ease = Easing.bezier(0.65, 0, 0.35, 1);

export const cameraAt = (content: Box, keys: CamKey[], t: number): View => {
  const target = (k: CamKey): View => (k.box ? viewForBox(content, k.box, k.pad, k.zoom) : fullView(content));
  let view = fullView(content);
  for (const k of keys) {
    if (t < k.t) break;
    const to = target(k);
    const p = ease(interpolate(t - k.t, [0, k.dur ?? 0.8], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
    // Interpolate zoom in log space so zooming in and out feel symmetric.
    const z = Math.exp(Math.log(view.z) + (Math.log(to.z) - Math.log(view.z)) * p);
    view = clampView(content, { cx: view.cx + (to.cx - view.cx) * p, cy: view.cy + (to.cy - view.cy) * p, z });
  }
  return view;
};
