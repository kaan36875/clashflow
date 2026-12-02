import { Audio } from '@remotion/media';
import React from 'react';
import { interpolate, Sequence, staticFile } from 'remotion';
import { sec } from '../theme';

// "The Mountain – Promo" (Pixabay). 120 BPM; the main section repeats every 32 s, so
// 44 s and 76 s are near-identical (waveform similarity 0.998) and form a seamless loop.
const FILE = 'music-mountain.mp3';
/** Where the music starts in the file: the beat comes in at 4 s. */
const START_AT = 4;
/** Loop: when playback reaches LOOP_FROM, continue from LOOP_TO (one extra 32 s phrase). */
const LOOP_FROM = 76;
const LOOP_TO = 44;
const XFADE = 0.25;
/**
 * Cold open: the song keeps its original length and ends on the end card as before (see SONG_FROM in
 * Main.tsx). Before it, we play a piece of the main section (energetic, fits the teaser) that
 * cross-fades into the song's start. CHECK BY EAR: this join has not been listened to.
 */
const COLD_OPEN_FROM = LOOP_TO;
const COLD_OPEN_XFADE = 0.5;

/** Music level under the voice (about 10 dB below the narration) and in intro/outro. */
export const MUSIC_UNDER_VOICE = 0.07;
export const MUSIC_OPEN = 0.2;

type Props = {
  durationInFrames: number;
  /** Global frame where the song starts; everything before it is the cold-open cue. */
  songFrom: number;
  /** Global frame where the first sentence starts / the last sentence ends. */
  voiceFrom: number;
  voiceUntil: number;
};

/** Quiet music bed for the whole video, edited so the track's own ending lands on the end card. */
export const BackgroundMusic: React.FC<Props> = ({ durationInFrames, songFrom, voiceFrom, voiceUntil }) => {
  const ramp = sec(0.6);
  const jumpAt = songFrom + sec(LOOP_FROM - START_AT); // video frame where the loop happens
  const cx = sec(COLD_OPEN_XFADE);
  const x = sec(XFADE);

  const level = (f: number): number => {
    const down = interpolate(f, [voiceFrom - ramp, voiceFrom], [MUSIC_OPEN, MUSIC_UNDER_VOICE], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const up = interpolate(f, [voiceUntil, voiceUntil + ramp], [0, MUSIC_OPEN - MUSIC_UNDER_VOICE], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const fadeIn = interpolate(f, [0, sec(0.4)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    const fadeOut = interpolate(f, [durationInFrames - sec(2.2), durationInFrames - 1], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (down + up) * fadeIn * fadeOut;
  };

  return (
    <>
      {songFrom > 0 ? (
        <Sequence durationInFrames={songFrom + cx} name="Music (cold open)" layout="none">
          <Audio
            src={staticFile(FILE)}
            trimBefore={sec(COLD_OPEN_FROM)}
            volume={(f) => level(f) * interpolate(f, [songFrom, songFrom + cx], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
          />
        </Sequence>
      ) : null}
      <Sequence from={songFrom} durationInFrames={jumpAt - songFrom + x} name="Music (start → loop)" layout="none">
        <Audio
          src={staticFile(FILE)}
          trimBefore={sec(START_AT)}
          volume={(f) =>
            level(f + songFrom) *
            interpolate(f, [0, songFrom > 0 ? cx : 0], [songFrom > 0 ? 0 : 1, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) *
            interpolate(f + songFrom, [jumpAt, jumpAt + x], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
          }
        />
      </Sequence>
      <Sequence from={jumpAt} durationInFrames={durationInFrames - jumpAt} name="Music (loop → end)" layout="none">
        <Audio
          src={staticFile(FILE)}
          trimBefore={sec(LOOP_TO)}
          volume={(f) => level(f + jumpAt) * interpolate(f, [0, x], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
        />
      </Sequence>
    </>
  );
};
