import { linearTiming, TransitionSeries } from '@remotion/transitions';
import React from 'react';
import { TRANSITION_FRAMES, type SceneSchedule } from './schedule';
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
  { id: 'Scene1', comp: Scene1, schedule: SCENE1 },
  { id: 'Scene2', comp: Scene2, schedule: SCENE2 },
  { id: 'Scene3', comp: Scene3, schedule: SCENE3 },
  { id: 'Scene4', comp: Scene4, schedule: SCENE4 },
  { id: 'Scene5', comp: Scene5, schedule: SCENE5 },
  { id: 'Scene6', comp: Scene6, schedule: SCENE6 },
  { id: 'Scene7', comp: Scene7, schedule: SCENE7 },
  { id: 'Scene8', comp: Scene8, schedule: SCENE8 },
];

// Transition after scene i (1→2, 2→3, …).
const TRANSITIONS = [zoomThrough, lightSweep, whipPan, zoomThrough, lightSweep, whipPan, zoomThrough];

export const MAIN_DURATION =
  SCENE_LIST.reduce((acc, s) => acc + s.schedule.durationInFrames, 0) - TRANSITIONS.length * TRANSITION_FRAMES;

/** The full demo: eight scenes joined by fast transitions. */
export const Main: React.FC = () => (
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
);
