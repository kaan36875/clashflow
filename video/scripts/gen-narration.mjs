import fs from 'node:fs';
const [, , infoPath, csvPath, outPath] = process.argv;
const texts = {};
for (const line of fs.readFileSync(infoPath, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^Narration (\d)\.(\d)\.mp3:\s*(.+)$/i);
  if (m) texts[`${m[1]}.${m[2]}`] = m[3].trim();
}
const rows = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).map((l) => {
  const [file, dur, sil] = l.split(';');
  const id = file.match(/narration-(\d)-(\d)/).slice(1).join('.');
  const s = sil.split(',').filter(Boolean).map(Number);
  const duration = Number(dur);
  let start = 0, end = duration;
  if (s.length >= 2 && s[0] < 0.01) start = s[1];
  if (s.length >= 2 && Math.abs(s[s.length - 1] - duration) < 0.02) end = s[s.length - 2];
  const r = (x) => Math.round(x * 1000) / 1000;
  const pauses = [];
  for (let i = 0; i + 1 < s.length; i += 2) {
    if (s[i] > start + 0.05 && s[i + 1] < end - 0.05) pauses.push([r(s[i]), r(s[i + 1])]);
  }
  return { id, file, text: texts[id], durationSec: r(duration), speechStartSec: r(start), speechEndSec: r(end), pauses };
});
const missing = rows.filter((r) => !r.text).map((r) => r.id);
if (missing.length) throw new Error('No text for ' + missing.join(','));
const out = `// Generated from video-src/invideo/narration-info.txt + ffprobe/silencedetect (-45 dB).
// Text is verbatim from narration-info.txt. Do not rewrite it.
// durationSec = file length; speechStartSec/speechEndSec = where the voice actually starts/ends
// (the files contain leading/trailing silence padding).

export type Narration = {
  id: string;
  file: string;
  text: string;
  durationSec: number;
  speechStartSec: number;
  speechEndSec: number;
  /** Internal silences [start, end] in seconds, usually at punctuation. */
  pauses: [number, number][];
};

export const NARRATION: Narration[] = ${JSON.stringify(rows, null, 2)};

export const narrationById = (id: string): Narration => {
  const n = NARRATION.find((x) => x.id === id);
  if (!n) throw new Error(\`Unknown narration \${id}\`);
  return n;
};
`;
fs.writeFileSync(outPath, out);
for (const r of rows) console.log(r.id, r.durationSec, r.speechStartSec, r.speechEndSec, (r.speechEndSec - r.speechStartSec).toFixed(2));
