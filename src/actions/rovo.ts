// Rovo actions for the "BIM Coordination Assistant" agent. Each returns short,
// structured text that always cites issue keys, so the agent can answer
// without inventing anything.
import { adfToText } from '../../shared/domain/adf';
import type { ImportRecord, OverviewIssue } from '../../shared/domain/contract';
import { confluenceAsUser, jiraAsUser } from '../jira/client';
import { getComments, getIssue, getProject, searchJql } from '../jira/issues';
import { BCF_LABEL } from '../../shared/domain/model';
import { forgeStore, keys } from '../storage/kvs';
import { logError } from '../log';
import type { AppCtx, ProjectRef } from '../domain/context';
import { getImportRecord, listImports } from '../domain/importer';
import { getIssueBcf } from '../domain/issue';
import { NO_DISCIPLINE, NO_STOREY, filterIssues, latestRound, loadBcfIssues, previousRound, summarize } from '../domain/overview';
import { parseImportedComment } from '../domain/mapping';
import { createCoordinationReport } from './report';

interface RovoPayload {
  [input: string]: unknown;
  context?: { jira?: { projectKey?: string; issueKey?: string }; confluence?: { spaceKey?: string } };
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** Fallback when the agent runs outside Jira (for example in Confluence): the project of the most recently updated BCF issue. */
async function projectOfLatestBcfIssue(jira: ReturnType<typeof jiraAsUser>): Promise<ProjectRef | undefined> {
  try {
    const page = await searchJql(jira, `labels = ${BCF_LABEL} ORDER BY updated DESC`, { maxResults: 1 });
    const prefix = page.issues[0]?.key.split('-')[0];
    const p = prefix ? await getProject(jira, prefix) : undefined;
    return p ? { id: p.id, key: p.key } : undefined;
  } catch {
    return undefined;
  }
}

async function resolveProject(payload: RovoPayload): Promise<AppCtx> {
  const jira = jiraAsUser();
  const fromIssue = str(payload.context?.jira?.issueKey)?.split('-')[0];
  const key = str(payload.projectKey) ?? str(payload.context?.jira?.projectKey) ?? fromIssue;
  let project: ProjectRef | undefined;
  if (key) {
    const p = await getProject(jira, key.toUpperCase());
    if (!p) throw new Error(`Project "${key}" was not found or you do not have access to it.`);
    project = { id: p.id, key: p.key };
  } else {
    project = (await forgeStore.get<ProjectRef>(keys.lastProject())) ?? (await projectOfLatestBcfIssue(jira));
  }
  if (!project) throw new Error('No project given and no BCF import found yet. Ask the user for the Jira project key.');
  return { jira, store: forgeStore, project };
}

async function run(name: string, fn: () => Promise<string>): Promise<string> {
  try {
    return await fn();
  } catch (e) {
    logError(`action ${name} failed`, e);
    return `ERROR: ${e instanceof Error ? e.message : String(e)}`;
  }
}

function age(iso: string | undefined): string {
  if (!iso) return '?';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? 'today' : `${days}d`;
}

function line(i: OverviewIssue): string {
  return [
    i.key,
    i.summary,
    i.storey ?? NO_STOREY,
    i.discipline ?? NO_DISCIPLINE,
    i.status,
    i.assignee ?? 'Unassigned',
    `age ${age(i.created)}`,
    i.dueDate ? `due ${i.dueDate}${i.overdue ? ' (OVERDUE)' : ''}` : 'no due date',
  ].join(' | ');
}

export async function searchBcfIssues(payload: RovoPayload): Promise<string> {
  return run('search-bcf-issues', async () => {
    const ctx = await resolveProject(payload);
    const { issues, truncated } = await loadBcfIssues(ctx);
    const filter = {
      ...(str(payload.storey) ? { storey: str(payload.storey)! } : {}),
      ...(str(payload.discipline) ? { discipline: str(payload.discipline)! } : {}),
      ...(str(payload.status) ? { status: str(payload.status)! } : {}),
      ...(str(payload.topicType) ? { topicType: str(payload.topicType)! } : {}),
      ...(str(payload.assignee) ? { assignee: str(payload.assignee)! } : {}),
      ...(str(payload.since) ? { since: str(payload.since)! } : {}),
    };
    const limit = Math.min(Math.max(Number(payload.limit) || 20, 1), 100);
    const { issues: found, storeysMatched } = filterIssues(issues, filter);
    const storeys = [...new Set(issues.map((i) => i.storey).filter(Boolean))];
    const header = [
      `Project ${ctx.project.key}: ${found.length} matching BCF issue(s) out of ${issues.length}.`,
      `Filters: ${Object.entries(filter).map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}.`,
      storeysMatched ? `Storey "${filter.storey}" matched: ${storeysMatched.join(', ') || 'NO STOREY (known storeys: ' + storeys.join(', ') + ')'}.` : '',
      truncated ? 'Note: only the first 1000 BCF issues were scanned.' : '',
    ].filter(Boolean);
    if (found.length === 0) return [...header, 'No matching issues. Do not invent any.'].join('\n');
    const byAssignee = new Map<string, number>();
    for (const i of found) byAssignee.set(i.assignee ?? 'Unassigned', (byAssignee.get(i.assignee ?? 'Unassigned') ?? 0) + 1);
    return [
      ...header,
      `By assignee: ${[...byAssignee].map(([a, n]) => `${a}: ${n}`).join(', ')}.`,
      'KEY | summary | storey | discipline | status | assignee | age | due',
      ...found.slice(0, limit).map(line),
      found.length > limit ? `…and ${found.length - limit} more (increase limit to see them).` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
}

export async function getBcfIssueContext(payload: RovoPayload): Promise<string> {
  return run('get-bcf-issue-context', async () => {
    const issueKey = (str(payload.issueKey) ?? str(payload.context?.jira?.issueKey))?.toUpperCase();
    if (!issueKey) return 'ERROR: issueKey is required.';
    const ctx = await resolveProject({ ...payload, projectKey: issueKey.split('-')[0] });
    const [bcf, issue, comments] = await Promise.all([
      getIssueBcf(ctx, issueKey),
      getIssue(ctx.jira, issueKey, ['summary', 'status', 'assignee', 'priority', 'duedate', 'created', 'description']),
      getComments(ctx.jira, issueKey, 50),
    ]);
    if (!issue) return `ERROR: ${issueKey} was not found.`;
    const p = bcf.property;
    const f = issue.fields;
    const out = [
      `${issue.key}: ${f.summary ?? ''}`,
      `Status: ${f.status?.name ?? '?'} | Priority: ${f.priority?.name ?? '-'} | Assignee: ${f.assignee?.displayName ?? 'Unassigned'} | Due: ${f.duedate ?? '-'}`,
    ];
    if (!p) {
      out.push('This issue was not imported from BCF (it will be exported as a new BCF topic).');
    } else {
      out.push(
        `BCF topic ${p.topicGuid} | type ${p.topicType ?? '-'} | BCF status ${p.bcfStatus ?? '-'} | storey ${p.storey ?? NO_STOREY} | discipline ${p.discipline ?? NO_DISCIPLINE}`,
        `Source file: ${p.sourceFile ?? '-'} | created ${p.created ?? '-'} by ${p.author ?? '-'} | last BCF change ${p.modified ?? '-'}`,
        `Elements: ${p.componentCount} component(s)${p.typeCounts ? ' — ' + Object.entries(p.typeCounts).map(([t, n]) => `${n} × ${t}`).join(', ') : ''}${p.elementNames?.length ? ' — ' + p.elementNames.join(', ') : ''}`,
        `Viewpoints: ${p.viewpoints.length}${p.viewpoints[0]?.camera ? ` (first: ${p.viewpoints[0].camera.type} camera at ${p.viewpoints[0].camera.viewPoint.map((n) => n.toFixed(1)).join(', ')})` : ''}`,
        'Revision history:',
        ...p.history.slice(-10).map((h) => `- ${h.at.slice(0, 10)} ${h.change}${h.detail ? `: ${h.detail}` : ''}`),
      );
    }
    const description = adfToText(f.description).split('\n').filter((l) => !l.startsWith('Imported from BCF')).join('\n').trim();
    if (description) out.push(`Description: ${description.slice(0, 800)}`);
    const last = comments.slice(-5);
    out.push(`Last ${last.length} of ${comments.length} comment(s):`);
    for (const c of last) {
      const parsed = parseImportedComment(adfToText(c.body));
      out.push(`- ${(parsed.date ?? c.created).slice(0, 10)} ${parsed.author ?? c.author?.displayName ?? '?'}: ${parsed.comment.slice(0, 300)}`);
    }
    return out.join('\n');
  });
}

/** The exact issues of the latest round, so the agent never fills "new" or "resolved" lists from other data. */
function roundLists(issues: OverviewIssue[], latest: ImportRecord | undefined): string[] {
  if (!latest) return [];
  const fresh = issues.filter((i) => i.createdInImport === latest.importId);
  const gone = [...latest.resolved, ...latest.closed];
  return [
    `NEW IN THIS ROUND (${fresh.length}, list exactly these):`,
    ...(fresh.length ? fresh.slice(0, 30).map((i) => `- ${line(i)}`) : ['- none']),
    `RESOLVED/CLOSED IN THIS ROUND (${gone.length}, list exactly these):`,
    ...(gone.length ? gone.slice(0, 30).map((i) => `- ${i.key} ${i.title}${i.detail ? ` — ${i.detail}` : ''}`) : ['- none']),
  ];
}

export async function summarizeCoordinationStatus(payload: RovoPayload): Promise<string> {
  return run('summarize-coordination-status', async () => {
    const ctx = await resolveProject(payload);
    const [{ issues, truncated }, imports] = await Promise.all([loadBcfIssues(ctx), listImports(ctx)]);
    const ov = summarize(ctx.project.key, issues, imports, truncated);
    if (ov.total === 0) return `Project ${ctx.project.key} has no BCF issues yet.`;
    const since = str(payload.since);
    const out = [
      `Project ${ov.projectKey}: ${ov.total} BCF issues — ${ov.open} to do, ${ov.inProgress} in progress, ${ov.done} done, ${ov.overdue} overdue.`,
      ov.latestImport
        ? `Latest coordination round: ${ov.latestImport.fileName} imported ${ov.latestImport.at.slice(0, 10)}. NEW IN THIS ROUND: ${ov.newThisRound}. RESOLVED/CLOSED IN THIS ROUND: ${ov.resolvedThisRound}. (Use these numbers for "new this week / this round".)`
        : 'No import rounds recorded.',
      ...roundLists(issues, ov.latestImport),
      `Storeys in this project: ${ov.storeys.join(', ')}.`,
      `Disciplines: ${ov.disciplines.join(', ')}.`,
      'Open issues by storey (open/total per discipline):',
      ...ov.storeys.map(
        (s) =>
          `- ${s}: ${ov.disciplines
            .map((d) => ({ d, c: ov.matrix[s]?.[d] }))
            .filter((x) => x.c)
            .map((x) => `${x.d} ${x.c!.open}/${x.c!.total}`)
            .join(', ')}`,
      ),
    ];
    const overdue = issues.filter((i) => i.overdue);
    if (overdue.length > 0) out.push('Overdue:', ...overdue.slice(0, 15).map((i) => `- ${line(i)}`));
    if (since) {
      const fresh = filterIssues(issues, { since }).issues.filter((i) => Date.parse(i.created ?? '') >= Date.parse(since));
      out.push(`Created in Jira since ${since}: ${fresh.length} (counts every topic imported in that period, possibly across several rounds; for "new this round" use the latest round line above)`, ...fresh.slice(0, 20).map((i) => `- ${line(i)}`));
    }
    return out.join('\n');
  });
}

function listBlock(title: string, items: ImportRecord['created']): string[] {
  if (items.length === 0) return [`${title}: none.`];
  return [`${title} (${items.length}):`, ...items.slice(0, 30).map((i) => `- ${i.key} ${i.title}${i.detail ? ` — ${i.detail}` : ''}`)];
}

export async function compareCoordinationRounds(payload: RovoPayload): Promise<string> {
  return run('compare-coordination-rounds', async () => {
    const ctx = await resolveProject(payload);
    const id = str(payload.importId);
    const imports = await listImports(ctx);
    const rec = id ? await getImportRecord(ctx, id) : latestRound(imports);
    if (!rec) return `Project ${ctx.project.key} has no BCF import rounds yet.`;
    const prev = previousRound(imports, rec);
    const c = rec.counts;
    return [
      `Round ${rec.importId}: ${rec.fileName} imported ${rec.at.slice(0, 16).replace('T', ' ')} UTC (BCF ${rec.bcfVersion}, ${rec.totalTopics} topics).`,
      prev ? `Compared with the previous round: ${prev.fileName} (${prev.at.slice(0, 10)}).` : 'This was the first round.',
      `Counts: ${c.new} new, ${c.updated} updated, ${c.resolved} resolved via BCF status, ${c.closed} closed because missing from the file, ${c.unchanged} unchanged, ${c.failed} failed.`,
      ...listBlock('New', rec.created),
      ...listBlock('Resolved', rec.resolved),
      ...listBlock('Closed (missing from file)', rec.closed),
      ...listBlock('Updated', rec.updated.filter((u) => !rec.resolved.some((r) => r.key === u.key))),
      rec.unmappedUsers.length > 0 ? `Assignees not found in Jira: ${rec.unmappedUsers.join(', ')}.` : '',
      rec.failures.length > 0 ? `Failures: ${rec.failures.slice(0, 10).map((f) => `${f.title}: ${f.error}`).join('; ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  });
}

export async function createCoordinationReportAction(payload: RovoPayload): Promise<string> {
  return run('create-coordination-report', async () => {
    const spaceKey = str(payload.spaceKey) ?? str(payload.context?.confluence?.spaceKey);
    if (!spaceKey) return 'ERROR: spaceKey is required. Ask the user which Confluence space to use.';
    const ctx = await resolveProject(payload);
    const r = await createCoordinationReport({ ...ctx, confluence: confluenceAsUser() }, spaceKey, str(payload.title));
    return `Created Confluence page "${r.title}": ${r.url}`;
  });
}
