// Coordination status: loads all BCF issues of a project once and derives the
// overview, matrix and filtered lists used by the UI, Rovo actions and reports.
import type { ImportRecord, MatrixCell, Overview, OverviewIssue } from '../../shared/domain/contract';
import { DEFAULT_STOREY_RULES } from '../../shared/domain/enrich';
import { BCF_LABEL, PROPERTY_KEY } from '../../shared/domain/model';
import { searchAll } from '../jira/issues';
import type { AppCtx } from './context';
import { listImports, propertyOf } from './importer';

export const NO_STOREY = 'No storey';
export const NO_DISCIPLINE = 'No discipline';

export function bcfBaseJql(projectKeyOrId: string): string {
  return `project = ${projectKeyOrId} AND labels = ${BCF_LABEL}`;
}

export async function loadBcfIssues(ctx: AppCtx, cap = 1000): Promise<{ issues: OverviewIssue[]; truncated: boolean }> {
  const { issues, truncated } = await searchAll(ctx.jira, `${bcfBaseJql(ctx.project.id)} ORDER BY created ASC`, {
    fields: ['summary', 'status', 'assignee', 'duedate', 'priority', 'created', 'updated'],
    properties: [PROPERTY_KEY],
    cap,
  });
  const today = new Date().toISOString().slice(0, 10);
  return {
    truncated,
    issues: issues.map((i) => {
      const p = propertyOf(i);
      const cat = i.fields.status?.statusCategory.key;
      const statusCategory: OverviewIssue['statusCategory'] = cat === 'done' || cat === 'indeterminate' ? cat : 'new';
      const o: OverviewIssue = {
        key: i.key,
        summary: i.fields.summary ?? '',
        status: i.fields.status?.name ?? '',
        statusCategory,
        overdue: !!i.fields.duedate && i.fields.duedate < today && statusCategory !== 'done',
      };
      const set = <K extends keyof OverviewIssue>(k: K, v: OverviewIssue[K] | undefined | null): void => {
        if (v !== undefined && v !== null && v !== '') o[k] = v;
      };
      set('storey', p?.storey);
      set('discipline', p?.discipline);
      set('topicType', p?.topicType);
      set('priority', i.fields.priority?.name);
      set('assignee', i.fields.assignee?.displayName);
      set('assigneeEmail', i.fields.assignee?.emailAddress);
      set('dueDate', i.fields.duedate);
      set('created', i.fields.created);
      set('updated', i.fields.updated);
      set('lastImportId', p?.lastImportId);
      set('createdInImport', p?.history.find((h) => h.change === 'created')?.importId);
      set('componentCount', p?.componentCount);
      return o;
    }),
  };
}

/** Natural storey order: Basement, Level 0, Level 1 … Level 10, Roof, then others. */
export function storeyRank(s: string): [number, string] {
  const l = s.toLowerCase();
  if (s === NO_STOREY) return [9_999, s];
  if (/basement|bodrum|^b\d|underground/.test(l)) return [-100 - (Number(/\d+/.exec(l)?.[0]) || 1), s];
  if (/roof|çatı|cati/.test(l)) return [5_000, s];
  const n = /-?\d+/.exec(l);
  if (n) return [Number(n[0]), s];
  return [4_000, s];
}

export function sortStoreys(list: Iterable<string>): string[] {
  return [...new Set(list)].sort((a, b) => {
    const [ra, sa] = storeyRank(a);
    const [rb, sb] = storeyRank(b);
    return ra - rb || sa.localeCompare(sb);
  });
}

const changed = (r: ImportRecord): boolean => r.counts.new + r.counts.updated + r.counts.resolved + r.counts.closed > 0;

/**
 * The latest coordination round: the newest finished import that changed something.
 * Re-importing the same file (all topics unchanged) is not a new round.
 */
export function latestRound(imports: ImportRecord[]): ImportRecord | undefined {
  const done = imports.filter((r) => r.status === 'done');
  return done.find(changed) ?? done[0] ?? imports[0];
}

/** The round before `rec`, skipping re-imports that changed nothing. */
export function previousRound(imports: ImportRecord[], rec: ImportRecord): ImportRecord | undefined {
  const older = imports.slice(imports.findIndex((r) => r.importId === rec.importId) + 1).filter((r) => r.status === 'done');
  return older.find(changed) ?? older[0];
}

export function summarize(projectKey: string, issues: OverviewIssue[], imports: ImportRecord[], truncated = false): Overview {
  const latest = latestRound(imports);
  const matrix: Record<string, Record<string, MatrixCell>> = {};
  const disciplines = new Set<string>();
  for (const i of issues) {
    const s = i.storey ?? NO_STOREY;
    const d = i.discipline ?? NO_DISCIPLINE;
    disciplines.add(d);
    const row = (matrix[s] ??= {});
    const cell = (row[d] ??= { open: 0, total: 0 });
    cell.total++;
    if (i.statusCategory !== 'done') cell.open++;
  }
  const discOrder = (d: string): number => (d === NO_DISCIPLINE ? 99 : d.includes('×') ? 0 : 1);
  const o: Overview = {
    projectKey,
    total: issues.length,
    open: issues.filter((i) => i.statusCategory === 'new').length,
    inProgress: issues.filter((i) => i.statusCategory === 'indeterminate').length,
    done: issues.filter((i) => i.statusCategory === 'done').length,
    overdue: issues.filter((i) => i.overdue).length,
    newThisRound: latest ? issues.filter((i) => i.createdInImport === latest.importId).length : 0,
    resolvedThisRound: latest ? latest.counts.resolved + latest.counts.closed : 0,
    storeys: sortStoreys(Object.keys(matrix)),
    disciplines: [...disciplines].sort((a, b) => discOrder(a) - discOrder(b) || a.localeCompare(b)),
    matrix,
    truncated,
  };
  if (latest) o.latestImport = latest;
  return o;
}

export async function getOverview(ctx: AppCtx): Promise<Overview> {
  const [{ issues, truncated }, imports] = await Promise.all([loadBcfIssues(ctx), listImports(ctx)]);
  return summarize(ctx.project.key, issues, imports, truncated);
}

// ---------------------------------------------------------------------------
// Flexible filters for Rovo ("3. kat", "L03", "level 3" → "Level 3")
// ---------------------------------------------------------------------------

function canonicalStorey(input: string): string | undefined {
  for (const rule of DEFAULT_STOREY_RULES) {
    const m = new RegExp(rule.pattern, 'iu').exec(input);
    if (m) return rule.value.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? '');
  }
  return undefined;
}

/** Maps a user's storey wording onto the storey names that exist in the project. */
export function matchStoreys(query: string, known: string[]): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return known;
  const exact = known.filter((k) => k.toLowerCase() === q);
  if (exact.length > 0) return exact;
  const canon = canonicalStorey(query)?.toLowerCase();
  if (canon) {
    const byCanon = known.filter((k) => k.toLowerCase() === canon || canonicalStorey(k)?.toLowerCase() === canon);
    if (byCanon.length > 0) return byCanon;
  }
  return known.filter((k) => k.toLowerCase().includes(q));
}

const DISCIPLINE_SYNONYMS: Record<string, string> = {
  structure: 'structural',
  structural: 'structural',
  struct: 'structural',
  str: 'structural',
  statik: 'structural',
  yapı: 'structural',
  yapi: 'structural',
  mep: 'mep',
  hvac: 'mep',
  mechanical: 'mep',
  electrical: 'mep',
  plumbing: 'mep',
  mekanik: 'mep',
  tesisat: 'mep',
  elektrik: 'mep',
  architecture: 'architectural',
  architectural: 'architectural',
  arch: 'architectural',
  mimari: 'architectural',
};

export function matchesDiscipline(query: string, discipline: string | undefined): boolean {
  if (!discipline) return false;
  const d = discipline.toLowerCase();
  const tokens = query
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((t) => t.length > 1 && !['and', 've', 'vs', 'x', 'clash', 'clashes', 'çakışma'].includes(t));
  if (tokens.length === 0) return true;
  return tokens.every((t) => d.includes(DISCIPLINE_SYNONYMS[t] ?? t));
}

export function matchesStatus(query: string, i: OverviewIssue): boolean {
  const q = query.trim().toLowerCase();
  if (['open', 'unresolved', 'active', 'açık', 'acik', 'not done'].includes(q)) return i.statusCategory !== 'done';
  if (['to do', 'todo', 'new'].includes(q)) return i.statusCategory === 'new';
  if (['in progress', 'progress', 'devam'].includes(q)) return i.statusCategory === 'indeterminate';
  if (['done', 'closed', 'resolved', 'kapalı', 'kapali', 'çözüldü'].includes(q)) return i.statusCategory === 'done';
  return i.status.toLowerCase() === q;
}

export interface IssueFilter {
  storey?: string;
  discipline?: string;
  status?: string;
  topicType?: string;
  assignee?: string;
  since?: string;
}

export function filterIssues(issues: OverviewIssue[], f: IssueFilter): { issues: OverviewIssue[]; storeysMatched?: string[] } {
  let out = issues;
  let storeysMatched: string[] | undefined;
  if (f.storey) {
    const known = sortStoreys(issues.map((i) => i.storey).filter((s): s is string => !!s));
    storeysMatched = matchStoreys(f.storey, known);
    out = out.filter((i) => i.storey && storeysMatched!.includes(i.storey));
  }
  if (f.discipline) out = out.filter((i) => matchesDiscipline(f.discipline!, i.discipline));
  if (f.status) out = out.filter((i) => matchesStatus(f.status!, i));
  if (f.topicType) out = out.filter((i) => (i.topicType ?? '').toLowerCase() === f.topicType!.trim().toLowerCase());
  if (f.assignee) {
    const a = f.assignee.trim().toLowerCase();
    out = out.filter((i) => (i.assignee ?? '').toLowerCase().includes(a) || (i.assigneeEmail ?? '').toLowerCase() === a);
  }
  if (f.since) {
    const ms = Date.parse(f.since);
    if (!Number.isNaN(ms)) out = out.filter((i) => Date.parse(i.updated ?? i.created ?? '') >= ms || Date.parse(i.created ?? '') >= ms);
  }
  return storeysMatched ? { issues: out, storeysMatched } : { issues: out };
}
