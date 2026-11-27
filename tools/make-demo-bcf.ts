// Generates the synthetic demo project and test fixtures.
//
//   npm run demo
//
// Outputs (all synthetic, no customer data):
//   demo/round-1.bcfzip            25 topics, first coordination round
//   demo/round-2.bcfzip            one week later: 6 resolved, 4 new, 3 with new comments, 1 dropped
//   demo/element-index.json        IfcGuid → { t: IFC type, s: storey, n: name }
//   static/public/demo/*           same files, bundled into the Custom UI for "Load demo project"
//   fixtures/bcf/synthetic/*       stress (200 topics) and edge cases for tests
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import JSZip from 'jszip';
import { writeBcf21 } from '../shared/bcf-core/write';
import { stableGuid } from '../shared/bcf-core/guid';
import type { BcfArchive, BcfComment, BcfComponent, BcfTopic, BcfViewpoint, Vec3 } from '../shared/bcf-core/types';
import { Canvas, type RGB } from './png';

const ROOT = join(__dirname, '..');
const DEMO_DIR = join(ROOT, 'demo');
const PUBLIC_DIR = join(ROOT, 'static', 'public', 'demo');
const FIXTURE_DIR = join(ROOT, 'fixtures', 'bcf', 'synthetic');

// ---------------------------------------------------------------------------
// Deterministic randomness
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const IFC_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
function ifcGuid(rand: () => number): string {
  let s = IFC_CHARS[Math.floor(rand() * 4)]!;
  for (let i = 1; i < 22; i++) s += IFC_CHARS[Math.floor(rand() * 64)]!;
  return s;
}

// ---------------------------------------------------------------------------
// Synthetic building: "Harbor View Medical Center" (fictional)
// ---------------------------------------------------------------------------
const PROJECT = { id: stableGuid('demo:project'), name: 'Harbor View Medical Center (demo)' };
const STOREYS = ['Basement', 'Level 1', 'Level 2', 'Level 3', 'Roof'] as const;
type Storey = (typeof STOREYS)[number];
const STOREY_CODE: Record<Storey, string> = { Basement: 'B1', 'Level 1': '1', 'Level 2': '2', 'Level 3': '3', Roof: 'R' };

type Kind = 'column' | 'beam' | 'slab' | 'duct' | 'pipe' | 'tray' | 'sprinkler' | 'wall' | 'door' | 'ceiling';
const KIND: Record<Kind, { ifc: string; label: (code: string, n: number) => string; color: RGB; model: string }> = {
  column: { ifc: 'IfcColumn', label: (c, n) => `Column C-${c}-${String.fromCharCode(65 + (n % 6))}${(n % 8) + 1}`, color: [166, 170, 176], model: 'STR' },
  beam: { ifc: 'IfcBeam', label: (c, n) => `Beam B-${c}-${String(n + 1).padStart(2, '0')}`, color: [150, 156, 164], model: 'STR' },
  slab: { ifc: 'IfcSlab', label: (c, n) => `Slab S-${c}-${n + 1}`, color: [190, 193, 198], model: 'STR' },
  duct: { ifc: 'IfcDuctSegment', label: (c, n) => `Supply duct SA-${c}${String(n + 1).padStart(2, '0')}`, color: [76, 154, 255], model: 'MEP' },
  pipe: { ifc: 'IfcPipeSegment', label: (c, n) => `CHW pipe CHW-${c}-${String(n + 1).padStart(2, '0')}`, color: [54, 179, 126], model: 'MEP' },
  tray: { ifc: 'IfcCableCarrierSegment', label: (c, n) => `Cable tray CT-${c}-${n + 1}`, color: [255, 153, 31], model: 'MEP' },
  sprinkler: { ifc: 'IfcFireSuppressionTerminal', label: (c, n) => `Sprinkler head SP-${c}-${n + 11}`, color: [229, 73, 58], model: 'MEP' },
  wall: { ifc: 'IfcWall', label: (c, n) => `Wall W-${c}-${n + 20} (fire rated)`, color: [233, 214, 168], model: 'ARC' },
  door: { ifc: 'IfcDoor', label: (c, n) => `Door D-${c}-${n + 1}`, color: [196, 160, 120], model: 'ARC' },
  ceiling: { ifc: 'IfcCovering', label: (c, n) => `Suspended ceiling CL-${c}-${n + 1}`, color: [222, 226, 230], model: 'ARC' },
};

interface Element {
  guid: string;
  kind: Kind;
  storey: Storey;
  name: string;
  pos: Vec3;
}

const rand = mulberry32(20261201);
const elements: Element[] = [];
const pools = new Map<string, Element[]>();
for (const [si, storey] of STOREYS.entries()) {
  for (const kind of Object.keys(KIND) as Kind[]) {
    const list: Element[] = [];
    for (let n = 0; n < 12; n++) {
      const el: Element = {
        guid: ifcGuid(rand),
        kind,
        storey,
        name: KIND[kind].label(STOREY_CODE[storey], n),
        pos: [Math.round(rand() * 600) / 10, Math.round(rand() * 400) / 10, si * 4.2 - 4.2 + 2.8],
      };
      list.push(el);
      elements.push(el);
    }
    pools.set(`${storey}|${kind}`, list);
  }
}
const used = new Map<string, number>();
function take(storey: Storey, kind: Kind): Element {
  const key = `${storey}|${kind}`;
  const i = used.get(key) ?? 0;
  used.set(key, i + 1);
  const el = pools.get(key)![i % 12];
  if (!el) throw new Error(`pool exhausted ${key}`);
  return el;
}

// ---------------------------------------------------------------------------
// Snapshot rendering
// ---------------------------------------------------------------------------
function horizontal(k: Kind): boolean {
  return k === 'beam' || k === 'duct' || k === 'pipe' || k === 'tray' || k === 'ceiling';
}

function renderSnapshot(a: Element, b: Element, seed: number): Uint8Array {
  const r = mulberry32(seed);
  const c = new Canvas(480, 300);
  c.verticalGradient([228, 234, 242], [196, 205, 218]);
  // floor slab + grid
  c.poly([[0, 250], [480, 250], [480, 300], [0, 300]], [176, 182, 190]);
  for (let x = -200; x < 700; x += 60) c.line(x, 300, x + 90, 250, [160, 167, 176]);
  for (let y = 0; y < 250; y += 50) c.line(0, y, 480, y, [214, 220, 229]);

  const cx = 200 + r() * 80;
  const cy = 120 + r() * 50;
  // Faded context: a few background columns and a beam line.
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * 120 + r() * 20;
    c.poly([[x, 40], [x + 22, 40], [x + 22, 250], [x, 250]], [205, 211, 220], 0.8);
  }
  c.poly([[0, 52], [480, 52], [480, 66], [0, 66]], [205, 211, 220], 0.8);

  const thickness = (k: Kind): number =>
    k === 'beam' ? 46 : k === 'duct' ? 40 : k === 'tray' ? 16 : k === 'ceiling' ? 10 : k === 'pipe' ? 18 : 24;
  const long = (el: Element): void => {
    const th = thickness(el.kind);
    c.box(20, cy - th / 2, 440, th, 26, KIND[el.kind].color);
  };
  const cross = (el: Element): void => {
    const th = thickness(el.kind);
    c.box(cx - 32, cy - th / 2 + 6, 64, th, 170, KIND[el.kind].color); // runs "into" the screen
  };
  const vertical = (el: Element): void => {
    const w = el.kind === 'column' ? 44 : el.kind === 'door' ? 70 : el.kind === 'wall' ? 30 : el.kind === 'sprinkler' ? 12 : 22;
    if (el.kind === 'sprinkler') c.box(cx - w / 2, cy, w, 40, 8, KIND[el.kind].color);
    else c.box(cx - w / 2, 30, w, 220, el.kind === 'wall' ? 140 : 30, KIND[el.kind].color);
  };
  const isVertical = (k: Kind): boolean => k === 'column' || k === 'wall' || k === 'door';

  if (a.kind === 'slab' || b.kind === 'slab') {
    const slab = a.kind === 'slab' ? a : b;
    const other = slab === a ? b : a;
    c.box(10, cy - 12, 460, 24, 60, KIND.slab.color);
    // riser penetrating the slab: drawn through it
    const w = thickness(other.kind);
    c.box(cx - w / 2, 20, w, 230, 20, KIND[other.kind].color);
    c.poly([[10, cy - 12], [470, cy - 12], [470, cy + 12], [10, cy + 12]], KIND.slab.color, 0.45);
  } else if (isVertical(a.kind) || isVertical(b.kind)) {
    const v = isVertical(a.kind) ? a : b;
    const o = v === a ? b : a;
    vertical(v);
    if (isVertical(o.kind)) vertical(o);
    else long(o);
  } else if (a.kind === 'sprinkler' || b.kind === 'sprinkler') {
    const s = a.kind === 'sprinkler' ? a : b;
    long(s === a ? b : a);
    vertical(s);
  } else {
    // both horizontal: structure (or the first) runs along the view, the other crosses it
    const primary = b.kind === 'beam' ? b : a;
    long(primary);
    cross(primary === a ? b : a);
  }
  c.ring(cx, cy, 34, [222, 53, 11], 4);
  c.ring(cx, cy, 40, [255, 255, 255], 1);
  return c.toPng();
}

// ---------------------------------------------------------------------------
// Topic construction
// ---------------------------------------------------------------------------
const PEOPLE = {
  bim: 'bim.manager@example.com',
  mep: 'mep.coordinator@example.com',
  str: 'structural.lead@example.com',
  arc: 'architect@example.com',
};
type Who = keyof typeof PEOPLE;

interface TopicSpec {
  storey: Storey;
  a: Kind;
  b: Kind;
  status: string;
  priority: 'Critical' | 'Major' | 'Normal' | 'Minor';
  who: Who;
  type?: 'Clash' | 'Issue' | 'Request';
  title?: string;
  description?: string;
  comments?: Array<[Who, string]>;
  dueInDays: number;
  extraViewpoint?: boolean;
}

const ROUND1_SPECS: TopicSpec[] = [
  { storey: 'Level 3', a: 'duct', b: 'beam', status: 'Open', priority: 'Critical', who: 'mep', dueInDays: 4, comments: [['str', 'Beam depth cannot change here. Please reroute the duct below the beam or split into two runs.']] },
  { storey: 'Level 3', a: 'pipe', b: 'beam', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 7 },
  { storey: 'Level 3', a: 'duct', b: 'column', status: 'Active', priority: 'Critical', who: 'mep', dueInDays: 3, comments: [['mep', 'Rerouting along gridline C. Updated model expected Thursday.']] },
  { storey: 'Level 3', a: 'tray', b: 'beam', status: 'Open', priority: 'Normal', who: 'mep', dueInDays: 10 },
  { storey: 'Level 3', a: 'sprinkler', b: 'duct', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 7 },
  { storey: 'Level 3', a: 'wall', b: 'duct', status: 'Open', priority: 'Major', who: 'arc', dueInDays: 7, comments: [['arc', 'Fire-rated wall: penetration needs a fire damper, not just a sleeve.']] },
  { storey: 'Level 2', a: 'duct', b: 'beam', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 7, extraViewpoint: true },
  { storey: 'Level 2', a: 'pipe', b: 'column', status: 'Active', priority: 'Normal', who: 'str', dueInDays: 10 },
  { storey: 'Level 2', a: 'tray', b: 'duct', status: 'Open', priority: 'Minor', who: 'mep', dueInDays: 14 },
  { storey: 'Level 2', a: 'ceiling', b: 'duct', status: 'Open', priority: 'Normal', who: 'arc', dueInDays: 10 },
  { storey: 'Level 2', a: 'pipe', b: 'beam', status: 'Open', priority: 'Major', who: 'str', dueInDays: 5 },
  { storey: 'Level 1', a: 'duct', b: 'beam', status: 'Open', priority: 'Critical', who: 'mep', dueInDays: 2, comments: [['bim', 'Raised in last week’s meeting as well. Blocking ceiling layout for the emergency department.'], ['mep', 'Working on it with the duct fabricator.']] },
  { storey: 'Level 1', a: 'door', b: 'column', status: 'Open', priority: 'Major', who: 'arc', dueInDays: 7 },
  { storey: 'Level 1', a: 'pipe', b: 'wall', status: 'Resolved', priority: 'Minor', who: 'mep', dueInDays: -3 },
  { storey: 'Level 1', a: 'sprinkler', b: 'beam', status: 'Open', priority: 'Normal', who: 'mep', dueInDays: 10 },
  { storey: 'Level 1', a: 'tray', b: 'column', status: 'Active', priority: 'Normal', who: 'mep', dueInDays: 8 },
  { storey: 'Basement', a: 'pipe', b: 'slab', status: 'Open', priority: 'Critical', who: 'str', dueInDays: 3, comments: [['str', 'Core drilling through the transfer slab is not allowed at this location.']] },
  { storey: 'Basement', a: 'duct', b: 'beam', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 6 },
  { storey: 'Basement', a: 'pipe', b: 'pipe', status: 'Open', priority: 'Normal', who: 'mep', dueInDays: 12 },
  { storey: 'Basement', a: 'tray', b: 'duct', status: 'Resolved', priority: 'Minor', who: 'mep', dueInDays: -2 },
  { storey: 'Roof', a: 'duct', b: 'beam', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 9 },
  { storey: 'Roof', a: 'pipe', b: 'slab', status: 'Active', priority: 'Normal', who: 'str', dueInDays: 11 },
  { storey: 'Roof', a: 'wall', b: 'column', status: 'Open', priority: 'Minor', who: 'arc', dueInDays: 15 },
  {
    storey: 'Level 2', a: 'slab', b: 'duct', status: 'Open', priority: 'Major', who: 'str', type: 'Request', dueInDays: 6,
    title: 'Request: confirm slab penetration size for riser R-2',
    description: 'MEP requests a 600 × 400 mm opening in the Level 2 slab for riser R-2. Structural to confirm size, edge distance to the column and whether trimmer bars are needed.',
  },
  {
    storey: 'Level 3', a: 'wall', b: 'duct', status: 'Open', priority: 'Critical', who: 'mep', type: 'Issue', dueInDays: 5,
    title: 'Missing fire damper where duct crosses fire-rated shaft wall',
    description: 'The supply duct crosses the 2-hour shaft wall without a fire damper. Add a damper and an access panel, and update the fire strategy drawings.',
  },
];

const ROUND1_DATE = Date.parse('2026-12-01T09:00:00Z');
const ROUND2_DATE = Date.parse('2026-12-08T09:00:00Z');
const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');
const DAY = 86_400_000;

function verb(a: Kind, b: Kind): string {
  if (b === 'slab') return 'penetrates';
  if (horizontal(a) && horizontal(b)) return 'crosses';
  return 'clashes with';
}

function makeViewpoint(seedKey: string, a: Element, b: Element, seed: number): BcfViewpoint {
  const target: Vec3 = [(a.pos[0] + b.pos[0]) / 2, (a.pos[1] + b.pos[1]) / 2, (a.pos[2] + b.pos[2]) / 2];
  const eye: Vec3 = [target[0] - 6.5, target[1] - 8, target[2] + 3.2];
  const d = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const len = Math.hypot(d[0]!, d[1]!, d[2]!);
  const dir: Vec3 = [d[0]! / len, d[1]! / len, d[2]! / len].map((v) => Math.round(v * 1e6) / 1e6) as Vec3;
  const comp = (el: Element): BcfComponent => ({ ifcGuid: el.guid, originatingSystem: `Synthetic ${KIND[el.kind].model} model` });
  return {
    guid: stableGuid(`vp:${seedKey}`),
    viewpointFile: 'viewpoint.bcfv',
    snapshotFile: 'snapshot.png',
    snapshot: renderSnapshot(a, b, seed),
    visinfo: {
      guid: stableGuid(`vp:${seedKey}`),
      camera: { type: 'perspective', viewPoint: eye.map((v) => Math.round(v * 1000) / 1000) as Vec3, direction: dir, up: [0, 0, 1], fov: 60 },
      components: {
        selection: [comp(a), comp(b)],
        visibility: { defaultVisibility: true, exceptions: [] },
        coloring: [
          { color: 'FFE5493A', components: [comp(a)] },
          { color: 'FF36B37E', components: [comp(b)] },
        ],
      },
      lines: [],
      clippingPlanes: [],
    },
  };
}

function headerFor(a: Element, b: Element): BcfTopic['headerFiles'] {
  const models = [...new Set([KIND[a.kind].model, KIND[b.kind].model])];
  return models.map((m) => ({
    ifcProject: '0YvctVUKr0kugbFTf53O9L',
    filename: `HVMC_${m}_R03.ifc`,
    date: '2026-11-28T17:00:00Z',
    isExternal: true,
  }));
}

function buildTopic(spec: TopicSpec, n: number, seedKey: string, createdAt: number): BcfTopic {
  const a = take(spec.storey, spec.a);
  const b = take(spec.storey, spec.b);
  const guid = stableGuid(`topic:${seedKey}`);
  const distance = 40 + Math.round(mulberry32(n * 97)() * 160);
  const clashTitle = `${a.name} ${verb(spec.a, spec.b)} ${b.name}`;
  const discipline = [KIND[a.kind].model, KIND[b.kind].model];
  const labels = ['Coordination', ...new Set(discipline.map((m) => (m === 'STR' ? 'Structure' : m === 'MEP' ? 'MEP' : 'Architecture')))];
  const comments: BcfComment[] = (spec.comments ?? []).map(([who, text], i) => ({
    guid: stableGuid(`comment:${seedKey}:${i}`),
    date: iso(createdAt + (i + 1) * 3_600_000),
    author: PEOPLE[who],
    comment: text,
  }));
  const vp = makeViewpoint(seedKey, a, b, n * 7919 + 13);
  const viewpoints = [vp];
  if (spec.extraViewpoint) {
    const vp2 = makeViewpoint(`${seedKey}:2`, b, a, n * 7919 + 31);
    vp2.viewpointFile = 'viewpoint-2.bcfv';
    vp2.snapshotFile = 'snapshot-2.png';
    viewpoints.push(vp2);
  }
  return {
    guid,
    title: spec.title ?? `Clash ${String(n).padStart(2, '0')}: ${clashTitle}`,
    description:
      spec.description ??
      `Hard clash, ${distance} mm overlap between ${a.name} (${KIND[a.kind].model} model) and ${b.name} (${KIND[b.kind].model} model). Detected by the weekly clash test "${KIND[a.kind].model} vs ${KIND[b.kind].model}".`,
    topicType: spec.type ?? 'Clash',
    topicStatus: spec.status,
    priority: spec.priority,
    index: n,
    labels,
    referenceLinks: [],
    assignedTo: PEOPLE[spec.who],
    dueDate: iso(createdAt + spec.dueInDays * DAY).slice(0, 10) + 'T17:00:00Z',
    stage: 'Design development',
    creationDate: iso(createdAt),
    creationAuthor: PEOPLE.bim,
    modifiedDate: iso(createdAt + 4 * 3_600_000),
    modifiedAuthor: PEOPLE.bim,
    headerFiles: headerFor(a, b),
    documentReferences: [],
    relatedTopics: [],
    comments,
    viewpoints,
  };
}

function archive(topics: BcfTopic[]): BcfArchive {
  return { version: '2.1', project: PROJECT, topics };
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

async function main(): Promise<void> {
  for (const d of [DEMO_DIR, PUBLIC_DIR, FIXTURE_DIR]) mkdirSync(d, { recursive: true });

  // Round 1
  const round1 = ROUND1_SPECS.map((s, i) => buildTopic(s, i + 1, `r1:${i}`, ROUND1_DATE + i * 600_000));

  // Round 2: copy round 1, then apply a week of coordination work.
  const round2 = round1.map(clone);
  const RESOLVED = [0, 2, 10, 13, 16, 21]; // includes 2 Level 3 clashes
  const NEW_COMMENTS: Array<[number, Who, string]> = [
    [1, 'mep', 'Pipe will be lowered by 150 mm. Waiting for hanger detail from the contractor.'],
    [6, 'str', 'Checked the beam: a 200 mm web opening is acceptable if it stays in the middle third of the span.'],
    [11, 'bim', 'Escalated to the design team meeting on Thursday. Still blocking the ceiling layout.'],
  ];
  const DROPPED = 22; // removed from the clash test (e.g. element deleted), stays open in Jira
  for (const i of RESOLVED) {
    const t = round2[i]!;
    t.topicStatus = i === 13 ? 'Closed' : 'Resolved';
    t.modifiedDate = iso(ROUND2_DATE - (i + 1) * 3_600_000);
    t.modifiedAuthor = t.assignedTo;
    t.comments.push({
      guid: stableGuid(`comment:r2:resolved:${i}`),
      date: iso(ROUND2_DATE - (i + 1) * 3_600_000),
      author: t.assignedTo ?? PEOPLE.bim,
      comment: 'Resolved in model revision R04. Verified in the clash run of 8 December.',
    });
  }
  for (const [i, who, text] of NEW_COMMENTS) {
    const t = round2[i]!;
    t.modifiedDate = iso(ROUND2_DATE - 2 * 3_600_000);
    t.modifiedAuthor = PEOPLE[who];
    t.comments.push({ guid: stableGuid(`comment:r2:new:${i}`), date: iso(ROUND2_DATE - 2 * 3_600_000), author: PEOPLE[who], comment: text });
  }
  const NEW_SPECS: TopicSpec[] = [
    { storey: 'Level 3', a: 'duct', b: 'beam', status: 'Open', priority: 'Critical', who: 'mep', dueInDays: 5 },
    { storey: 'Level 3', a: 'pipe', b: 'column', status: 'Open', priority: 'Major', who: 'mep', dueInDays: 7 },
    { storey: 'Level 2', a: 'tray', b: 'wall', status: 'Open', priority: 'Normal', who: 'arc', dueInDays: 10 },
    { storey: 'Roof', a: 'duct', b: 'slab', status: 'Open', priority: 'Major', who: 'str', dueInDays: 7 },
  ];
  const fresh = NEW_SPECS.map((s, i) => buildTopic(s, 26 + i, `r2:new:${i}`, ROUND2_DATE + i * 600_000));
  const round2Topics = [...round2.filter((_, i) => i !== DROPPED), ...fresh];

  const r1 = await writeBcf21(archive(round1));
  const r2 = await writeBcf21(archive(round2Topics));

  const index: Record<string, { t: string; s: string; n: string }> = {};
  for (const el of elements) index[el.guid] = { t: KIND[el.kind].ifc, s: el.storey, n: el.name };
  const indexJson = JSON.stringify(index);

  for (const dir of [DEMO_DIR, PUBLIC_DIR]) {
    writeFileSync(join(dir, 'round-1.bcfzip'), r1);
    writeFileSync(join(dir, 'round-2.bcfzip'), r2);
    writeFileSync(join(dir, 'element-index.json'), indexJson);
  }
  console.log(`round-1: ${round1.length} topics, ${(r1.byteLength / 1024).toFixed(0)} KB`);
  console.log(`round-2: ${round2Topics.length} topics, ${(r2.byteLength / 1024).toFixed(0)} KB`);
  console.log(`element index: ${elements.length} elements`);

  // Stress: 200 topics
  const kinds: Array<[Kind, Kind]> = [['duct', 'beam'], ['pipe', 'column'], ['tray', 'beam'], ['sprinkler', 'duct'], ['wall', 'pipe'], ['pipe', 'slab']];
  const statuses = ['Open', 'Open', 'Open', 'Active', 'Resolved'];
  const priorities: TopicSpec['priority'][] = ['Critical', 'Major', 'Normal', 'Minor'];
  const whos: Who[] = ['mep', 'str', 'arc', 'bim'];
  const stress: BcfTopic[] = [];
  for (let i = 0; i < 200; i++) {
    const [a, b] = kinds[i % kinds.length]!;
    stress.push(
      buildTopic(
        { storey: STOREYS[i % 5]!, a, b, status: statuses[i % 5]!, priority: priorities[i % 4]!, who: whos[i % 4]!, dueInDays: (i % 20) - 5 },
        i + 1,
        `stress:${i}`,
        ROUND1_DATE + i * 60_000,
      ),
    );
  }
  writeFileSync(join(FIXTURE_DIR, 'stress-200.bcfzip'), await writeBcf21(archive(stress)));

  await writeEdgeCases(round1[0]!);
  console.log(`fixtures written to ${FIXTURE_DIR}`);
}

async function zipOf(files: Record<string, string | Uint8Array>): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const [p, c] of Object.entries(files)) zip.file(p, c);
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

async function writeEdgeCases(sample: BcfTopic): Promise<void> {
  const out = (name: string, data: Uint8Array): void => writeFileSync(join(FIXTURE_DIR, name), data);
  const version21 = '<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="2.1"><DetailedVersion>2.1</DetailedVersion></Version>';
  const png = sample.viewpoints[0]!.snapshot!;

  out('edge-zero-topics.bcfzip', await zipOf({ 'bcf.version': version21 }));

  // Snapshot referenced in markup but missing in the archive
  const missing = clone(sample);
  missing.guid = stableGuid('edge:missing');
  missing.viewpoints = [{ ...missing.viewpoints[0]!, snapshot: undefined }];
  const bytes = await writeBcf21(archive([missing]));
  const z = await JSZip.loadAsync(bytes);
  const markupPath = `${missing.guid}/markup.bcf`;
  const markup = await z.file(markupPath)!.async('string');
  z.file(markupPath, markup.replace('<Viewpoint>viewpoint.bcfv</Viewpoint>', '<Viewpoint>viewpoint.bcfv</Viewpoint>\n    <Snapshot>snapshot.png</Snapshot>'));
  out('edge-missing-snapshot.bcfzip', await z.generateAsync({ type: 'uint8array' }));

  // Three viewpoints on one topic
  const multi = clone(sample);
  multi.guid = stableGuid('edge:multi');
  multi.viewpoints = [0, 1, 2].map((i) => ({
    ...clone(sample.viewpoints[0]!),
    guid: stableGuid(`edge:multi:vp:${i}`),
    viewpointFile: `Viewpoint_${i}.bcfv`,
    snapshotFile: `Snapshot_${i}.png`,
    snapshot: png,
  }));
  out('edge-multi-viewpoint.bcfzip', await writeBcf21(archive([multi])));

  // Turkish characters + UTF-8 BOM + Windows line endings
  const trGuid = stableGuid('edge:turkish');
  const trMarkup =
    '﻿<?xml version="1.0" encoding="utf-8"?>\r\n<Markup>\r\n  <Topic Guid="' + trGuid + '" TopicType="Çakışma" TopicStatus="Açık">\r\n' +
    '    <Title>3. kat kolon–kanal çakışması (ĞÜŞİÖÇ ğüşıöç)</Title>\r\n    <Labels>Mekanik Tesisat</Labels>\r\n    <CreationDate>2026-12-01T09:00:00+03:00</CreationDate>\r\n' +
    '    <CreationAuthor>koordinator@example.com</CreationAuthor>\r\n    <Description>Kanal, C-3-B4 kolonundan geçiyor.\r\nYeniden güzergâh gerekli.</Description>\r\n  </Topic>\r\n' +
    '  <Comment Guid="' + stableGuid('edge:turkish:c1') + '">\r\n    <Date>2026-12-02T10:00:00+03:00</Date>\r\n    <Author>statik@example.com</Author>\r\n    <Comment>Kiriş kesiti değişemez — şaft tarafından dolaşın.</Comment>\r\n  </Comment>\r\n</Markup>';
  out('edge-turkish-bom.bcfzip', await zipOf({ 'bcf.version': '﻿' + version21, [`${trGuid}/markup.bcf`]: trMarkup }));

  // BCF 2.0 style: default viewpoint.bcfv / snapshot.png without references, flat components
  const v20Guid = stableGuid('edge:v20');
  const comp = sample.viewpoints[0]!.visinfo!.components.selection;
  const v20Markup = `<?xml version="1.0" encoding="UTF-8"?>
<Markup>
  <Topic Guid="${v20Guid}" TopicType="Error" TopicStatus="Open">
    <Title>BCF 2.0 topic with default viewpoint</Title>
    <CreationDate>2026-12-01T09:00:00Z</CreationDate>
    <CreationAuthor>legacy@example.com</CreationAuthor>
  </Topic>
</Markup>`;
  const v20Vis = `<?xml version="1.0" encoding="UTF-8"?>
<VisualizationInfo>
  <Components>
    ${comp.map((c) => `<Component IfcGuid="${c.ifcGuid}" Selected="true" Visible="true" Color="FF0000" />`).join('\n    ')}
  </Components>
  <PerspectiveCamera>
    <CameraViewPoint><X>1</X><Y>2</Y><Z>3</Z></CameraViewPoint>
    <CameraDirection><X>0</X><Y>1</Y><Z>0</Z></CameraDirection>
    <CameraUpVector><X>0</X><Y>0</Y><Z>1</Z></CameraUpVector>
    <FieldOfView>45</FieldOfView>
  </PerspectiveCamera>
</VisualizationInfo>`;
  out(
    'edge-bcf20-default-viewpoint.bcfzip',
    await zipOf({
      'bcf.version': '<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="2.0"><DetailedVersion>2.0</DetailedVersion></Version>',
      [`${v20Guid}/markup.bcf`]: v20Markup,
      [`${v20Guid}/viewpoint.bcfv`]: v20Vis,
      [`${v20Guid}/snapshot.png`]: png,
    }),
  );

  // BCF 3.0 with comments/viewpoints inside the topic
  const v30Guid = stableGuid('edge:v30');
  const v30Vp = stableGuid('edge:v30:vp');
  const v30Markup = `<?xml version="1.0" encoding="UTF-8"?>
<Markup>
  <Header><Files><File IfcProject="0YvctVUKr0kugbFTf53O9L" isExternal="true"><Filename>HVMC_MEP_R03.ifc</Filename></File></Files></Header>
  <Topic Guid="${v30Guid}" ServerAssignedId="ISS-1" TopicType="Clash" TopicStatus="Active">
    <ReferenceLinks><ReferenceLink>https://example.com/issue/1</ReferenceLink></ReferenceLinks>
    <Title>BCF 3.0 topic</Title>
    <Priority>Major</Priority>
    <Labels><Label>MEP</Label><Label>Level 2</Label></Labels>
    <CreationDate>2026-12-01T09:00:00Z</CreationDate>
    <CreationAuthor>bim.manager@example.com</CreationAuthor>
    <DueDate>2026-12-20</DueDate>
    <AssignedTo>mep.coordinator@example.com</AssignedTo>
    <Description>Three-oh.</Description>
    <DocumentReferences><DocumentReference Guid="${stableGuid('edge:v30:doc')}"><Url>https://example.com/spec.pdf</Url><Description>Spec</Description></DocumentReference></DocumentReferences>
    <Comments>
      <Comment Guid="${stableGuid('edge:v30:c1')}"><Date>2026-12-02T09:00:00Z</Date><Author>structural.lead@example.com</Author><Comment>Looks fine.</Comment><Viewpoint Guid="${v30Vp}" /></Comment>
    </Comments>
    <Viewpoints>
      <ViewPoint Guid="${v30Vp}"><Viewpoint>${v30Vp}.bcfv</Viewpoint><Snapshot>${v30Vp}.png</Snapshot></ViewPoint>
    </Viewpoints>
  </Topic>
</Markup>`;
  const v30Vis = `<?xml version="1.0" encoding="UTF-8"?>
<VisualizationInfo Guid="${v30Vp}">
  <Components>
    <Selection>${comp.map((c) => `<Component IfcGuid="${c.ifcGuid}" />`).join('')}</Selection>
    <Visibility DefaultVisibility="true" />
  </Components>
  <OrthogonalCamera>
    <CameraViewPoint><X>10</X><Y>20</Y><Z>30</Z></CameraViewPoint>
    <CameraDirection><X>0</X><Y>0</Y><Z>-1</Z></CameraDirection>
    <CameraUpVector><X>0</X><Y>1</Y><Z>0</Z></CameraUpVector>
    <ViewToWorldScale>25</ViewToWorldScale>
    <AspectRatio>1.6</AspectRatio>
  </OrthogonalCamera>
</VisualizationInfo>`;
  out(
    'edge-bcf30.bcfzip',
    await zipOf({
      'bcf.version': '<?xml version="1.0" encoding="UTF-8"?>\n<Version VersionId="3.0" />',
      'project.bcfp': `<?xml version="1.0" encoding="UTF-8"?>\n<ProjectInfo><Project ProjectId="${PROJECT.id}"><Name>${PROJECT.name}</Name></Project></ProjectInfo>`,
      [`${v30Guid}/markup.bcf`]: v30Markup,
      [`${v30Guid}/${v30Vp}.bcfv`]: v30Vis,
      [`${v30Guid}/${v30Vp}.png`]: png,
    }),
  );

  out('not-bcf.zip', await zipOf({ 'readme.txt': 'just a zip' }));
  out('corrupt.bcfzip', new TextEncoder().encode('this is not a zip file at all'));
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
