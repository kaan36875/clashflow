import type { RestClient } from '../jira/client';
import type { KeyValueStore } from '../storage/kvs';
import { keys } from '../storage/kvs';
import { SettingsSchema, type Settings } from '../../shared/domain/guards';
import { defaultSettings } from '../../shared/domain/model';
import { getCreatableIssueTypes, getPriorities, searchUsers } from '../jira/issues';

export interface ProjectRef {
  id: string;
  key: string;
}

/** Everything a domain operation needs; built per invocation. */
export interface AppCtx {
  jira: RestClient;
  /** Client acting as the app (used for writes that need more than the user's permissions). */
  appJira?: RestClient;
  store: KeyValueStore;
  project: ProjectRef;
  accountId?: string;
}

export async function loadSettings(ctx: Pick<AppCtx, 'store' | 'project'>): Promise<Settings> {
  const saved = await ctx.store.get<unknown>(keys.settings(ctx.project.id));
  const defaults = defaultSettings();
  if (!saved) return defaults;
  const parsed = SettingsSchema.partial().safeParse(saved);
  if (!parsed.success) return defaults;
  const s = parsed.data;
  return {
    ...defaults,
    ...s,
    statusMap: { ...defaults.statusMap, ...(s.statusMap ?? {}) },
    priorityMap: { ...defaults.priorityMap, ...(s.priorityMap ?? {}) },
    userMap: Object.fromEntries(Object.entries(s.userMap ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
    storeyRules: s.storeyRules && s.storeyRules.length > 0 ? s.storeyRules : defaults.storeyRules,
    disciplineRules: s.disciplineRules && s.disciplineRules.length > 0 ? s.disciplineRules : defaults.disciplineRules,
  };
}

/** Configured issue type, else "Task", else the first non-subtask type of the project. */
export async function resolveIssueTypeId(ctx: AppCtx, settings: Settings): Promise<string> {
  const types = await getCreatableIssueTypes(ctx.jira, ctx.project.id);
  if (settings.issueTypeId && types.some((t) => t.id === settings.issueTypeId)) return settings.issueTypeId;
  const pick = types.find((t) => t.name.toLowerCase() === 'task') ?? types.find((t) => t.name.toLowerCase() !== 'epic') ?? types[0];
  if (!pick) throw new Error('This project has no issue type that can be created.');
  return pick.id;
}

export async function priorityNameSet(ctx: AppCtx): Promise<Set<string>> {
  try {
    return new Set((await getPriorities(ctx.jira)).map((p) => p.name.toLowerCase()));
  } catch {
    return new Set();
  }
}

/**
 * Resolves a BCF e-mail address to a Jira accountId: settings table first,
 * then user search (Jira matches e-mail even when it is hidden from profiles).
 */
export class UserResolver {
  private readonly cache = new Map<string, string | undefined>();
  readonly unresolved = new Set<string>();

  constructor(
    private readonly ctx: AppCtx,
    private readonly settings: Settings,
    /** Lookups from earlier batches of the same import ('' = not found). */
    seed: Record<string, string> = {},
  ) {
    // Unresolved seeds are already listed on the import record by earlier batches.
    for (const [k, v] of Object.entries(seed)) this.cache.set(k, v || undefined);
  }

  /** Lookups to carry over to the next batch ('' = not found). */
  snapshot(): Record<string, string> {
    return Object.fromEntries([...this.cache].map(([k, v]) => [k, v ?? '']));
  }

  async resolve(value: string | undefined): Promise<string | undefined> {
    if (!value) return undefined;
    const key = value.trim().toLowerCase();
    if (this.cache.has(key)) return this.cache.get(key);
    let id: string | undefined = this.settings.userMap[key];
    if (!id && key.includes('@')) {
      try {
        const users = (await searchUsers(this.ctx.jira, key)).filter((u) => u.active !== false && (u.accountType ?? 'atlassian') === 'atlassian');
        const exact = users.find((u) => u.emailAddress?.toLowerCase() === key);
        id = exact?.accountId ?? (users.length === 1 ? users[0]!.accountId : undefined);
      } catch {
        id = undefined;
      }
    }
    if (!id) this.unresolved.add(value.trim());
    this.cache.set(key, id);
    return id;
  }
}
