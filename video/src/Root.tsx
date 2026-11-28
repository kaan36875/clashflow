import React from 'react';
import { Composition } from 'remotion';
import { Main, MAIN_DURATION, SCENE_LIST } from './Main';
import { FPS, HEIGHT, WIDTH } from './theme';

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Clashflow" component={Main} durationInFrames={MAIN_DURATION} fps={FPS} width={WIDTH} height={HEIGHT} />
    {SCENE_LIST.map((s) => (
      <Composition key={s.id} id={s.id} component={s.comp} durationInFrames={s.schedule.durationInFrames} fps={FPS} width={WIDTH} height={HEIGHT} />
    ))}
  </>
);
