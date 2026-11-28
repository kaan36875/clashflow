#!/usr/bin/env bash
# Measures narration durations and silences; output feeds gen-narration.mjs.
# Usage (from video/): bash scripts/measure-audio.sh > scripts/audio.csv
cd "$(dirname "$0")/../public" || exit 1
for f in narration-*.mp3; do
  d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  sil=$(ffmpeg -hide_banner -i "$f" -af silencedetect=noise=-45dB:d=0.2 -f null - 2>&1 \
    | grep -oE 'silence_(start|end): [0-9.]+' | awk '{print $2}' | tr '\n' ',')
  echo "$f;$d;$sil"
done
