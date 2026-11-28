import { Audio } from '@remotion/media';
import React from 'react';
import { Sequence, staticFile } from 'remotion';
import type { PlacedLine } from '../schedule';

/** Plays the scene's narration sentences at their scheduled positions (silence padding trimmed). */
export const NarrationTrack: React.FC<{ lines: PlacedLine[] }> = ({ lines }) => (
  <>
    {lines.map((l) => (
      <Sequence key={l.n.id} from={l.audioFrom} durationInFrames={l.audioDuration} layout="none" name={`Narration ${l.n.id}`}>
        <Audio src={staticFile(l.n.file)} trimBefore={l.audioTrimBefore} />
      </Sequence>
    ))}
  </>
);
