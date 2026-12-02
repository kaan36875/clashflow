import { linearTiming, TransitionSeries } from '@remotion/transitions';
import React from 'react';
import { AbsoluteFill } from 'remotion';
import { BackgroundMusic } from './components/BackgroundMusic';
import { TRANSITION_FRAMES, type SceneSchedule } from './schedule';
import { sec } from './theme';
import { Scene0, SCENE0 } from './scenes/Scene0';
import { Scene1, SCENE1 } from './scenes/Scene1';
import { Scene2, SCENE2 } from './scenes/Scene2';
import { Scene3, SCENE3 } from './scenes/Scene3';
import { Scene4, SCENE4 } from './scenes/Scene4';
import { Scene5, SCENE5 } from './scenes/Scene5';
import { Scene6, SCENE6 } from './scenes/Scene6';
import { Scene7, SCENE7 } from './scenes/Scene7';
import { Scene8, SCENE8 } from './scenes/Scene8';
import { lightSweep, whipPan, zoomThrough } from './transitions';

type Entry = { id: string; comp: React.FC; schedule: SceneSchedule };

export const SCENE_LIST: Entry[] = [
  { id: 'Scene0', comp: Scene0, schedule: SCENE0 },
  { id: 'Scene1', comp: Scene1, schedule: SCENE1 },
  { id: 'Scene2', comp: Scene2, schedule: SCENE2 },
  { id: 'Scene3', comp: Scene3, schedule: SCENE3 },
  { id: 'Scene4', comp: Scene4, schedule: SCENE4 },
  { id: 'Scene5', comp: Scene5, schedule: SCENE5 },
  { id: 'Scene6', comp: Scene6, schedule: SCENE6 },
  { id: 'Scene7', comp: Scene7, schedule: SCENE7 },
  { id: 'Scene8', comp: Scene8, schedule: SCENE8 },
];

// Transition after scene i (0→1, 1→2, …).
const TRANSITIONS = [whipPan, zoomThrough, lightSweep, whipPan, zoomThrough, lightSweep, whipPan, zoomThrough];

export const MAIN_DURATION =
  SCENE_LIST.reduce((acc, s) => acc + s.schedule.durationInFrames, 0) - TRANSITIONS.length * TRANSITION_FRAMES;

/** Global start frame of each scene (each transition overlaps the previous scene's end). */
const SCENE_OFFSETS = SCENE_LIST.map((_, i) =>
  SCENE_LIST.slice(0, i).reduce((acc, s) => acc + s.schedule.durationInFrames - TRANSITION_FRAMES, 0),
);
const FIRST = SCENE_LIST[0].schedule.lines[0];
const LAST_SCENE = SCENE_LIST[SCENE_LIST.length - 1].schedule;
const LAST = LAST_SCENE.lines[LAST_SCENE.lines.length - 1];
const VOICE_FROM = sec(FIRST.voiceStart);
const VOICE_UNTIL = SCENE_OFFSETS[SCENE_OFFSETS.length - 1] + sec(LAST.voiceEnd);

/**
 * The music was edited for the original 3922-frame cut (Scenes 1–8), so that the song's own ending lands
 * on the end card. Anchor the song to the end of the video; everything before it is the cold-open cue.
 */
const SONG_FRAMES = 3922;
const SONG_FROM = Math.max(0, MAIN_DURATION - SONG_FRAMES);

/** The full demo: cold open + eight scenes joined by fast transitions, over a quiet music bed. */
export const Main: React.FC = () => (
  <AbsoluteFill>
    <TransitionSeries>
      {SCENE_LIST.map((s, i) => (
        <React.Fragment key={s.id}>
          <TransitionSeries.Sequence durationInFrames={s.schedule.durationInFrames} name={s.id} premountFor={30}>
            <s.comp />
          </TransitionSeries.Sequence>
          {i < TRANSITIONS.length ? (
            <TransitionSeries.Transition presentation={TRANSITIONS[i]()} timing={linearTiming({ durationInFrames: TRANSITION_FRAMES })} />
          ) : null}
        </React.Fragment>
      ))}
    </TransitionSeries>
    <BackgroundMusic durationInFrames={MAIN_DURATION} songFrom={SONG_FROM} voiceFrom={VOICE_FROM} voiceUntil={VOICE_UNTIL} />
  </AbsoluteFill>
);
