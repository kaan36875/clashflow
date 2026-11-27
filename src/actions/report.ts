import type { ReportResult } from '../../shared/domain/contract';
import type { RestClient } from '../jira/client';
import type { AppCtx } from '../domain/context';
import { listImports } from '../domain/importer';
import { loadBcfIssues, summarize } from '../domain/overview';
import { buildReportStorage, createReportPage, defaultReportTitle } from '../confluence/report';

/** Shared by the "Generate coordination report" button and the Rovo action. */
export async function createCoordinationReport(
  ctx: AppCtx & { confluence: RestClient },
  spaceKey: string,
  title?: string,
): Promise<ReportResult> {
  const [{ issues, truncated }, imports] = await Promise.all([loadBcfIssues(ctx), listImports(ctx)]);
  if (issues.length === 0) throw new Error(`Project ${ctx.project.key} has no BCF issues yet. Import a BCF file first.`);
  const overview = summarize(ctx.project.key, issues, imports, truncated);
  const storage = buildReportStorage(overview, issues);
  return createReportPage(ctx.confluence, spaceKey, title?.trim() || defaultReportTitle(ctx.project.key), storage);
}
