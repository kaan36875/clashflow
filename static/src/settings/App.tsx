import React from 'react';
import Button from '@atlaskit/button/new';
import Heading from '@atlaskit/heading';
import Select, { AsyncSelect } from '@atlaskit/select';
import SectionMessage from '@atlaskit/section-message';
import Textfield from '@atlaskit/textfield';
import { requestJira } from '@forge/bridge';
import { previewRules, type EnrichRule } from '@shared/domain/enrich';
import type { SettingsResponse } from '@shared/domain/contract';
import type { Settings } from '@shared/domain/guards';
import type { StatusCategory } from '@shared/domain/model';
import { call, errorText } from '../api';
import { Card, ErrorMessage, Loading, Muted, Row, Stack, colors, space, useAsync } from '../components/ui';

type Option = { label: string; value: string };
const CATEGORY_OPTIONS: Option[] = [
  { label: 'To Do', value: 'new' },
  { label: 'In Progress', value: 'indeterminate' },
  { label: 'Done', value: 'done' },
];

function Block({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Card padding="l">
      <Stack gap="m">
        <Stack gap="xs">
          <Heading size="small">{title}</Heading>
          <Muted>{description}</Muted>
        </Stack>
        {children}
      </Stack>
    </Card>
  );
}

const cell: React.CSSProperties = { padding: `${space.xs} ${space.s} ${space.xs} 0`, verticalAlign: 'middle' };

function MapEditor({
  entries,
  onChange,
  keyLabel,
  valueLabel,
  renderValue,
  placeholder,
}: {
  entries: Array<[string, string]>;
  onChange: (next: Array<[string, string]>) => void;
  keyLabel: string;
  valueLabel: string;
  renderValue: (value: string, set: (v: string) => void, key: string) => React.ReactNode;
  placeholder: string;
}) {
  const [draft, setDraft] = React.useState('');
  return (
    <Stack gap="s">
      <table style={{ borderCollapse: 'collapse', width: '100%', maxWidth: 720 }}>
        <thead>
          <tr>
            <th style={{ ...cell, textAlign: 'left', color: colors.subtle }}>{keyLabel}</th>
            <th style={{ ...cell, textAlign: 'left', color: colors.subtle }}>{valueLabel}</th>
            <th style={cell} />
          </tr>
        </thead>
        <tbody>
          {entries.map(([k, v], i) => (
            <tr key={k}>
              <td style={{ ...cell, width: '40%' }}>{k}</td>
              <td style={{ ...cell, width: '50%' }}>
                {renderValue(
                  v,
                  (nv) => onChange(entries.map((e, j) => (j === i ? [k, nv] : e))),
                  k,
                )}
              </td>
              <td style={cell}>
                <Button appearance="subtle" spacing="compact" onClick={() => onChange(entries.filter((_, j) => j !== i))} aria-label={`Remove ${k}`}>
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Row>
        <div style={{ width: 260 }}>
          <Textfield value={draft} placeholder={placeholder} onChange={(e) => setDraft((e.target as HTMLInputElement).value)} aria-label={`New ${keyLabel}`} />
        </div>
        <Button
          isDisabled={!draft.trim() || entries.some(([k]) => k === draft.trim().toLowerCase())}
          onClick={() => {
            onChange([...entries, [draft.trim().toLowerCase(), '']]);
            setDraft('');
          }}
        >
          Add
        </Button>
      </Row>
    </Stack>
  );
}

function UserPicker({ accountId, onChange }: { accountId: string; onChange: (id: string) => void }) {
  const [label, setLabel] = React.useState<string>(accountId);
  React.useEffect(() => {
    if (!accountId) return;
    requestJira(`/rest/api/3/user?accountId=${encodeURIComponent(accountId)}`)
      .then((r) => (r.ok ? r.json() : undefined))
      .then((u: { displayName?: string } | undefined) => u?.displayName && setLabel(u.displayName))
      .catch(() => undefined);
  }, [accountId]);
  const load = async (q: string): Promise<Option[]> => {
    if (q.trim().length < 2) return [];
    const r = await requestJira(`/rest/api/3/user/search?query=${encodeURIComponent(q)}&maxResults=10`);
    const users = (await r.json()) as Array<{ accountId: string; displayName: string; accountType?: string }>;
    return users.filter((u) => (u.accountType ?? 'atlassian') === 'atlassian').map((u) => ({ label: u.displayName, value: u.accountId }));
  };
  return (
    <AsyncSelect<Option>
      inputId={`user-${accountId || 'new'}`}
      loadOptions={load}
      value={accountId ? { label, value: accountId } : null}
      onChange={(o) => {
        if (o) {
          setLabel(o.label);
          onChange(o.value);
        }
      }}
      placeholder="Search Jira users…"
      aria-label="Jira user"
    />
  );
}

function RulesEditor({ rules, onChange, all, sample }: { rules: EnrichRule[]; onChange: (r: EnrichRule[]) => void; all: boolean; sample: string }) {
  const preview = previewRules(rules, sample, all);
  return (
    <Stack gap="s">
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            <th style={{ ...cell, textAlign: 'left', color: colors.subtle }}>Pattern (regular expression, case-insensitive)</th>
            <th style={{ ...cell, textAlign: 'left', color: colors.subtle }}>Value ($1 = first group)</th>
            <th style={cell} />
          </tr>
        </thead>
        <tbody>
          {rules.map((r, i) => (
            <tr key={i}>
              <td style={{ ...cell, width: '60%' }}>
                <Textfield
                  value={r.pattern}
                  isInvalid={preview.invalid.includes(r.pattern)}
                  onChange={(e) => onChange(rules.map((x, j) => (j === i ? { ...x, pattern: (e.target as HTMLInputElement).value } : x)))}
                  aria-label={`Rule ${i + 1} pattern`}
                />
              </td>
              <td style={{ ...cell, width: '30%' }}>
                <Textfield value={r.value} onChange={(e) => onChange(rules.map((x, j) => (j === i ? { ...x, value: (e.target as HTMLInputElement).value } : x)))} aria-label={`Rule ${i + 1} value`} />
              </td>
              <td style={cell}>
                <Button appearance="subtle" spacing="compact" onClick={() => onChange(rules.filter((_, j) => j !== i))}>
                  Remove
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div>
        <Button onClick={() => onChange([...rules, { pattern: '', value: '' }])}>Add rule</Button>
      </div>
      <Muted small>
        Result for the sample text: <strong>{preview.values.length ? preview.values.join(' × ') : 'no match'}</strong>
        {preview.invalid.length > 0 ? ` · ${preview.invalid.length} invalid pattern(s)` : ''}
      </Muted>
    </Stack>
  );
}

export function App() {
  const res = useAsync(() => call<SettingsResponse>('getSettings'), []);
  const [s, setS] = React.useState<Settings>();
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string }>();
  const [sample, setSample] = React.useState('Clash 12: Supply duct SA-301 crosses Beam B-3-01 (L03, MEP / Structure)');
  React.useEffect(() => {
    if (res.data) setS(res.data.settings);
  }, [res.data]);

  if (res.loading && !s) return <Loading />;
  if (res.error) return <ErrorMessage error={res.error} onRetry={res.reload} />;
  if (!s || !res.data) return null;
  const meta = res.data.meta;
  const update = (patch: Partial<Settings>): void => setS({ ...s, ...patch });

  const save = async (): Promise<void> => {
    setSaving(true);
    setMessage(undefined);
    try {
      const clean: Settings = {
        ...s,
        storeyRules: s.storeyRules.filter((r) => r.pattern.trim() && r.value.trim()),
        disciplineRules: s.disciplineRules.filter((r) => r.pattern.trim() && r.value.trim()),
        priorityMap: Object.fromEntries(Object.entries(s.priorityMap).filter(([, v]) => v)),
        userMap: Object.fromEntries(Object.entries(s.userMap).filter(([, v]) => v)),
      };
      setS(await call<Settings>('saveSettings', clean));
      setMessage({ ok: true, text: 'Settings saved. They apply to the next import.' });
    } catch (e) {
      setMessage({ ok: false, text: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const issueTypeOptions: Option[] = [{ label: 'Automatic (Task)', value: '' }, ...meta.issueTypes.map((t) => ({ label: t.name, value: t.id }))];
  const priorityOptions: Option[] = meta.priorities.map((p) => ({ label: p, value: p }));

  return (
    <div style={{ padding: `${space.m} ${space.l}`, maxWidth: 1000 }}>
      <Stack gap="l">
        <Row justify="space-between">
          <Stack gap="xs">
            <Heading size="large">Clashflow settings</Heading>
            <Muted>How BCF topics map onto issues in this project.</Muted>
          </Stack>
          <Button appearance="primary" isLoading={saving} onClick={() => void save()}>
            Save settings
          </Button>
        </Row>
        {message && (
          <SectionMessage appearance={message.ok ? 'success' : 'error'}>
            <p>{message.text}</p>
          </SectionMessage>
        )}

        <Block title="Issue type" description="Issue type used for new BCF topics.">
          <div style={{ maxWidth: 320 }}>
            <Select<Option>
              inputId="issue-type"
              aria-label="Issue type for new BCF topics"
              options={issueTypeOptions}
              value={issueTypeOptions.find((o) => o.value === (s.issueTypeId ?? '')) ?? issueTypeOptions[0]}
              onChange={(o) => {
                const { issueTypeId: _drop, ...rest } = s;
                setS(o?.value ? { ...rest, issueTypeId: o.value } : rest);
              }}
            />
          </div>
        </Block>

        <Block title="Statuses" description="Which Jira status category each BCF status moves an issue to. Export maps back the other way and keeps the original BCF wording when the category did not change.">
          <MapEditor
            entries={Object.entries(s.statusMap)}
            onChange={(e) => update({ statusMap: Object.fromEntries(e.map(([k, v]) => [k, (v || 'new') as StatusCategory])) })}
            keyLabel="BCF status"
            valueLabel="Jira status category"
            placeholder="e.g. waiting for approval"
            renderValue={(v, set, k) => (
              <Select<Option> inputId={`status-${k}`} aria-label={`Jira status for BCF status ${k}`} options={CATEGORY_OPTIONS} value={CATEGORY_OPTIONS.find((o) => o.value === v) ?? CATEGORY_OPTIONS[0]} onChange={(o) => o && set(o.value)} />
            )}
          />
          <Muted small>Statuses in this project: {meta.statuses.map((x) => `${x.name} (${CATEGORY_OPTIONS.find((o) => o.value === x.category)?.label ?? x.category})`).join(', ') || '—'}</Muted>
        </Block>

        <Block title="Priorities" description="BCF priority → Jira priority.">
          <MapEditor
            entries={Object.entries(s.priorityMap)}
            onChange={(e) => update({ priorityMap: Object.fromEntries(e) })}
            keyLabel="BCF priority"
            valueLabel="Jira priority"
            placeholder="e.g. blocker"
            renderValue={(v, set, k) => (
              <Select<Option> inputId={`priority-${k}`} aria-label={`Jira priority for BCF priority ${k}`} options={priorityOptions} value={priorityOptions.find((o) => o.value === v) ?? null} onChange={(o) => o && set(o.value)} placeholder="Choose…" />
            )}
          />
        </Block>

        <Block
          title="Users"
          description="BCF assigns topics by e-mail. Clashflow looks the address up in Jira; when a profile hides its e-mail or the address differs, map it here."
        >
          <MapEditor
            entries={Object.entries(s.userMap)}
            onChange={(e) => update({ userMap: Object.fromEntries(e) })}
            keyLabel="E-mail in BCF"
            valueLabel="Jira user"
            placeholder="name@company.com"
            renderValue={(v, set) => <UserPicker accountId={v} onChange={set} />}
          />
        </Block>

        <Block title="Labels" description="Prefix added to BCF labels when they become Jira labels (every BCF issue also gets the label “bcf”).">
          <div style={{ maxWidth: 200 }}>
            <Textfield value={s.labelPrefix} onChange={(e) => update({ labelPrefix: (e.target as HTMLInputElement).value })} aria-label="Label prefix" />
          </div>
        </Block>

        <Block
          title="Storey and discipline rules"
          description="Used when no element index is uploaded, or when it does not know an element. Rules are tested against the topic title, labels, stage and type."
        >
          <label>
            <div style={{ marginBottom: space.xs }}>Sample text for the live preview</div>
            <Textfield value={sample} onChange={(e) => setSample((e.target as HTMLInputElement).value)} />
          </label>
          <Heading size="xsmall">Storey (first matching rule wins)</Heading>
          <RulesEditor rules={s.storeyRules} onChange={(r) => update({ storeyRules: r })} all={false} sample={sample} />
          <Heading size="xsmall">Discipline (all matching rules are combined)</Heading>
          <RulesEditor rules={s.disciplineRules} onChange={(r) => update({ disciplineRules: r })} all sample={sample} />
        </Block>
      </Stack>
    </div>
  );
}
