// Storey / discipline enrichment. Pure functions, used in the browser before
// topics are sent to the backend (the element index never leaves the browser
// in full: only the derived storey/discipline/types are stored on issues).
import type { BcfComponent, BcfTopic } from '../bcf-core/types';

/** Element index produced by tools/ifc-index.py: IfcGuid → { type, storey, name }. */
export interface ElementIndexEntry {
  t?: string;
  s?: string;
  n?: string;
}
export type ElementIndex = Record<string, ElementIndexEntry>;

export interface EnrichRule {
  /** Case-insensitive regular expression tested against title, labels, stage and topic type. */
  pattern: string;
  /** Output value; "$1" is replaced by the first capture group. */
  value: string;
}

export interface EnrichRules {
  storeyRules: EnrichRule[];
  disciplineRules: EnrichRule[];
}

// Unicode-aware word boundaries (\b is ASCII-only, which breaks words like "çatı").
const W = (inner: string): string => String.raw`(?<![\p{L}\p{N}])(?:` + inner + String.raw`)(?![\p{L}\p{N}])`;

export const DEFAULT_STOREY_RULES: EnrichRule[] = [
  { pattern: W('basement|bodrum|b1|ug'), value: 'Basement' },
  { pattern: W(String.raw`ground floor|zemin kat|zemin|gf|level\s*0+|l0+`), value: 'Level 0' },
  { pattern: W(String.raw`(?:level|lvl|storey|floor|kat)[\s_-]*0*(\d{1,2})`), value: 'Level $1' },
  { pattern: W(String.raw`l0*(\d{1,2})`), value: 'Level $1' },
  { pattern: W(String.raw`0*(\d{1,2})\.\s*kat`), value: 'Level $1' },
  { pattern: W('roof|çatı|cati'), value: 'Roof' },
];

export const DEFAULT_DISCIPLINE_RULES: EnrichRule[] = [
  { pattern: W('mep|hvac|mechanical|electrical|plumbing|mekanik|elektrik|tesisat|ducts?|pipes?|sprinklers?|cable tray'), value: 'MEP' },
  { pattern: W('str|structural|structure|statik|beams?|columns?|slabs?|kiriş|kolon|döşeme'), value: 'Structural' },
  { pattern: W('arc|arch|architectural|architecture|mimari|walls?|doors?|windows?|ceilings?'), value: 'Architectural' },
];

export const DEFAULT_RULES: EnrichRules = {
  storeyRules: DEFAULT_STOREY_RULES,
  disciplineRules: DEFAULT_DISCIPLINE_RULES,
};

export type Discipline = 'Architectural' | 'Structural' | 'MEP';
const DISCIPLINE_ORDER: string[] = ['Architectural', 'Structural', 'MEP'];

const STRUCTURAL = /^Ifc(Column|Beam|Slab|Footing|Pile|ReinforcingBar|ReinforcingMesh|ReinforcingElement|Member|Plate|Tendon|Structural\w*)/i;
const MEP =
  /^Ifc(Duct\w*|Pipe\w*|Flow\w*|Cable\w*|AirTerminal\w*|Valve|Pump|Fan|SanitaryTerminal|LightFixture|Lamp|Distribution\w*|EnergyConversionDevice|UnitaryEquipment|Boiler|Chiller|Tank|Electric\w*|FireSuppressionTerminal|SpaceHeater|CoolingTower|Damper|Outlet|Switch\w*|Sensor|Alarm)/i;
const ARCHITECTURAL =
  /^Ifc(Wall\w*|Door\w*|Window\w*|Stair\w*|Railing|Roof|CurtainWall|Covering|Furnishing\w*|Furniture|Space|Ramp\w*|BuildingElementProxy)/i;

export function disciplineOfIfcType(ifcType: string): Discipline | undefined {
  if (STRUCTURAL.test(ifcType)) return 'Structural';
  if (MEP.test(ifcType)) return 'MEP';
  if (ARCHITECTURAL.test(ifcType)) return 'Architectural';
  return undefined;
}

/** "Structural × MEP" style label for a set of disciplines, in a stable order. */
export function joinDisciplines(ds: Iterable<string>): string | undefined {
  const set = [...new Set(ds)].sort((a, b) => {
    const ia = DISCIPLINE_ORDER.indexOf(a);
    const ib = DISCIPLINE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  return set.length === 0 ? undefined : set.join(' × ');
}

/** Components that describe what a topic is about: selection + coloured, else visible exceptions. */
export function relevantComponents(topic: BcfTopic): BcfComponent[] {
  const out: BcfComponent[] = [];
  const seen = new Set<string>();
  const push = (c: BcfComponent): void => {
    const key = c.ifcGuid ?? c.authoringToolId ?? '';
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  for (const vp of topic.viewpoints) {
    const comps = vp.visinfo?.components;
    if (!comps) continue;
    comps.selection.forEach(push);
    comps.coloring.forEach((col) => col.components.forEach(push));
  }
  if (out.length === 0) {
    for (const vp of topic.viewpoints) {
      const vis = vp.visinfo?.components.visibility;
      if (vis && !vis.defaultVisibility) vis.exceptions.forEach(push);
    }
  }
  return out;
}

function applyRules(rules: EnrichRule[], haystacks: string[], all: boolean): string[] {
  const found: string[] = [];
  for (const rule of rules) {
    let re: RegExp;
    try {
      re = new RegExp(rule.pattern, 'iu');
    } catch {
      continue; // invalid user rule: ignore
    }
    for (const h of haystacks) {
      const m = re.exec(h);
      if (m) {
        found.push(rule.value.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? ''));
        break;
      }
    }
    if (!all && found.length > 0) break;
  }
  return found;
}

export interface Enrichment {
  storey?: string;
  discipline?: string;
  ifcTypes: string[];
  typeCounts: Record<string, number>;
  /** Names of the clashing elements from the element index, if known. */
  elementNames: string[];
  componentCount: number;
}

function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | undefined;
  let bestN = 0;
  for (const [v, n] of counts) {
    if (n > bestN || (n === bestN && best !== undefined && v < best)) {
      best = v;
      bestN = n;
    }
  }
  return best;
}

export function enrichTopic(topic: BcfTopic, index: ElementIndex | undefined, rules: EnrichRules = DEFAULT_RULES): Enrichment {
  const comps = relevantComponents(topic);
  const typeCounts: Record<string, number> = {};
  const storeys: string[] = [];
  const disciplines: string[] = [];
  const elementNames: string[] = [];
  for (const c of comps) {
    const entry = c.ifcGuid ? index?.[c.ifcGuid] : undefined;
    if (!entry) continue;
    if (entry.t) {
      typeCounts[entry.t] = (typeCounts[entry.t] ?? 0) + 1;
      const d = disciplineOfIfcType(entry.t);
      if (d) disciplines.push(d);
    }
    if (entry.s) storeys.push(entry.s);
    if (entry.n && elementNames.length < 10) elementNames.push(entry.n);
  }
  const haystacks = [topic.title, ...topic.labels, topic.stage ?? '', topic.topicType ?? ''].filter((s) => s.length > 0);
  const result: Enrichment = {
    ifcTypes: Object.keys(typeCounts).sort(),
    typeCounts,
    elementNames,
    componentCount: comps.length,
  };
  const storey = mostCommon(storeys) ?? applyRules(rules.storeyRules, haystacks, false)[0];
  if (storey) result.storey = storey;
  const discipline = joinDisciplines(disciplines) ?? joinDisciplines(applyRules(rules.disciplineRules, haystacks, true));
  if (discipline) result.discipline = discipline;
  return result;
}

/** Validates and parses an element index JSON file. Unknown shapes return undefined. */
export function parseElementIndex(json: string): ElementIndex | undefined {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return undefined;
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const out: ElementIndex = {};
  for (const [guid, v] of Object.entries(data as Record<string, unknown>)) {
    if (typeof v !== 'object' || v === null) continue;
    const e = v as Record<string, unknown>;
    const entry: ElementIndexEntry = {};
    if (typeof e.t === 'string') entry.t = e.t;
    if (typeof e.s === 'string') entry.s = e.s;
    if (typeof e.n === 'string') entry.n = e.n;
    out[guid] = entry;
  }
  return out;
}

/** Live preview for the settings page: what a rule set yields for a sample text. */
export function previewRules(rules: EnrichRule[], sample: string, all = false): { values: string[]; invalid: string[] } {
  const invalid = rules.filter((r) => {
    try {
      new RegExp(r.pattern, 'iu');
      return false;
    } catch {
      return true;
    }
  });
  return { values: applyRules(rules, [sample], all), invalid: invalid.map((r) => r.pattern) };
}
