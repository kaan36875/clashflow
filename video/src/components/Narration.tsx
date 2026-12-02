import { Audio } from '@remotion/media';
import React from 'react';
import { Sequence, staticFile } from 'remotion';
import { hasAudio } from '../narrationPlaceholders';
import type { PlacedLine } from '../schedule';

/** Plays the scene's narration sentences at their scheduled positions (silence padding trimmed). Placeholder lines without an mp3 are skipped. */
export const NarrationTrack: React.FC<{ lines: PlacedLine[] }> = ({ lines }) => (
  <>
    {lines.filter((l) => hasAudio(l.n.id)).map((l) => (
      <Sequence key={l.n.id} from={l.audioFrom} durationInFrames={l.audioDuration} layout="none" name={`Narration ${l.n.id}`}>
        <Audio src={staticFile(l.n.file)} trimBefore={l.audioTrimBefore} />
      </Sequence>
    ))}
  </>
);
