// Custom UI resolver: one function, many named handlers. Every handler validates
// its payload with zod and returns a Result envelope instead of throwing, so the
// UI can show a human-readable message.
import Resolver from '@forge/resolver';
import { z } from 'zod';
import type { Result } from '../../shared/domain/contract';
import {
  ApplyTopicsSchema,
  ExportDataSchema,
  FinishImportSchema,
  ImportIdSchema,
  IssueKeySchema,
  LinkAttachmentsSchema,
  PlanImportSchema,
  PlanMissingSchema,
  ReportSchema,
  SaveThumbSchema,
  SettingsSchema,
  StartImportSchema,
  UploadAttachmentSchema,
} from '../../shared/domain/guards';
import { ApiError, confluenceAsUser, jiraAsUser } from '../jira/client';
import { forgeStore, keys } from '../storage/kvs';
import type { AppCtx, ProjectRef } from '../domain/context';
import { loadSettings } from '../domain/context';
import { applyTopics, finishImport, getImportRecord, listImports, planImport, planMissing, startImport } from '../domain/importer';
import { getIssueBcf, getProjectMeta, linkAttachments, saveThumb, uploadAttachmentFromBase64 } from '../domain/issue';
import { getExportData } from '../domain/exporter';
import { getOverview } from '../domain/overview';
import { createCoordinationReport } from '../actions/report';

interface ForgeContext {
  accountId?: string;
  siteUrl?: string;
  extension?: {
    project?: { id?: string | number; key?: string };
    issue?: { id?: string | number; key?: string };
  };
}

export class UserFacingError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function projectFrom(context: ForgeContext): ProjectRef {
  const p = context.extension?.project;
  if (!p?.id || !p.key) throw new UserFacingError('no-project', 'Open Clashflow from a Jira project.');
  return { id: String(p.id), key: p.key };
}

function appCtx(context: ForgeContext): AppCtx {
  return {
    jira: jiraAsUser(),
    store: forgeStore,
    project: projectFrom(context),
    ...(context.accountId ? { accountId: context.accountId } : {}),
  };
}

export function toError(e: unknown): { code: string; message: string } {
  if (e instanceof UserFacingError) return { code: e.code, message: e.message };
  if (e instanceof z.ZodError) {
    return { code: 'invalid-input', message: `Invalid request: ${e.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
  }
  if (e instanceof ApiError) {
    if (e.status === 401 || e.status === 403) return { code: 'forbidden', message: `Jira refused the request (${e.status}). Check that you have permission for this project. ${ApiError.summarize(e.body)}` };
    if (e.status === 429) return { code: 'rate-limited', message: 'Jira is rate limiting requests. Wait a minute and try again; finished items are kept.' };
    return { code: `http-${e.status}`, message: ApiError.summarize(e.body) || e.message };
  }
  return { code: 'error', message: e instanceof Error ? e.message : String(e) };
}

type Handler<I, R> = (ctx: AppCtx, input: I, context: ForgeContext) => Promise<R>;

function handle<S extends z.ZodType, R>(schema: S, fn: Handler<z.infer<S>, R>) {
  return async (req: { payload?: unknown; context: unknown }): Promise<Result<R>> => {
    try {
      const context = req.context as ForgeContext;
      const input = schema.parse(req.payload ?? {});
      return { ok: true, data: await fn(appCtx(context), input, context) };
    } catch (e) {
      console.error('resolver error', e);
      return { ok: false, error: toError(e) };
    }
  };
}

const none = z.object({}).passthrough();
const resolver = new Resolver();

resolver.define('getContextInfo', handle(none, async (ctx, _i, c) => ({ project: ctx.project, accountId: c.accountId ?? null, siteUrl: c.siteUrl ?? null })));
resolver.define('getOverview', handle(none, (ctx) => getOverview(ctx)));
resolver.define(
  'getSettings',
  handle(none, async (ctx) => ({ settings: await loadSettings(ctx), meta: await getProjectMeta(ctx) })),
);
resolver.define(
  'saveSettings',
  handle(SettingsSchema, async (ctx, settings) => {
    for (const r of [...settings.storeyRules, ...settings.disciplineRules]) {
      try {
        new RegExp(r.pattern, 'iu');
      } catch {
        throw new UserFacingError('invalid-rule', `The rule "${r.pattern}" is not a valid regular expression.`);
      }
    }
    await ctx.store.set(keys.settings(ctx.project.id), settings);
    return loadSettings(ctx);
  }),
);
resolver.define('planImport', handle(PlanImportSchema, (ctx, i) => planImport(ctx, i.topics)));
resolver.define('planMissing', handle(PlanMissingSchema, (ctx, i) => planMissing(ctx, i.guids)));
resolver.define('startImport', handle(StartImportSchema, (ctx, i) => startImport(ctx, i)));
resolver.define('applyTopics', handle(ApplyTopicsSchema, (ctx, i) => applyTopics(ctx, i)));
resolver.define(
  'finishImport',
  handle(FinishImportSchema.extend({ unchanged: z.number().int().nonnegative().default(0) }), (ctx, i) => finishImport(ctx, i)),
);
resolver.define('listImports', handle(none, (ctx) => listImports(ctx)));
resolver.define('getImport', handle(ImportIdSchema, (ctx, i) => getImportRecord(ctx, i.importId)));
resolver.define('linkAttachments', handle(LinkAttachmentsSchema, (ctx, i) => linkAttachments(ctx, i)));
resolver.define('saveThumb', handle(SaveThumbSchema, (ctx, i) => saveThumb(ctx, i)));
resolver.define('uploadAttachment', handle(UploadAttachmentSchema, (ctx, i) => uploadAttachmentFromBase64(ctx, i)));
resolver.define(
  'getIssueBcf',
  handle(IssueKeySchema.partial(), (ctx, i, c) => {
    const key = i.issueKey ?? c.extension?.issue?.key;
    if (!key) throw new UserFacingError('no-issue', 'No issue in context.');
    return getIssueBcf(ctx, key);
  }),
);
resolver.define('getExportData', handle(ExportDataSchema, (ctx, i) => getExportData(ctx, i)));
resolver.define(
  'createReport',
  handle(ReportSchema, (ctx, i) => createCoordinationReport({ ...ctx, confluence: confluenceAsUser() }, i.spaceKey, i.title)),
);

export const handler = resolver.getDefinitions();
