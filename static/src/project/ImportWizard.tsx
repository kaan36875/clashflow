import React from 'react';
import Button from '@atlaskit/button/new';
import DynamicTable from '@atlaskit/dynamic-table';
import Lozenge from '@atlaskit/lozenge';
import ProgressBar from '@atlaskit/progress-bar';
import SectionMessage from '@atlaskit/section-message';
import Tabs, { Tab, TabList, TabPanel } from '@atlaskit/tabs';
import Checkbox from '@atlaskit/checkbox';
import Toggle from '@atlaskit/toggle';
import Heading from '@atlaskit/heading';
import { token } from '@atlaskit/tokens';
import type { PlanEntry, FieldChange } from '@shared/domain/diff';
import { defaultApplyFields } from '@shared/domain/diff';
import type { ElementIndex } from '@shared/domain/enrich';
import type { FieldKey, Settings } from '@shared/domain/guards';
import { errorText, openJql } from '../api';
import { BytesImage, Card, ErrorMessage, Muted, Row, Stack, Stat, bcfStatusLozenge, colors, disciplineLozenge, plural, space } from '../components/ui';
import {
  fetchDemoFile,
  humanBcfError,
  parseFile,
  parseIndexFile,
  planAll,
  runImport,
  type ParsedFile,
  type Plan,
  type ProgressEvent,
  type RunOutcome,
} from './importEngine';

type Step =
  | { kind: 'select'; error?: string }
  | { kind: 'planning'; label: string; done: number; total: number }
  | { kind: 'preview'; parsed: ParsedFile; plan: Plan }
  | { kind: 'running'; parsed: ParsedFile; progress: ProgressEvent }
  | { kind: 'report'; parsed: ParsedFile; outcome: RunOutcome };

export interface ImportWizardProps {
  projectKey: string;
  settings: Settings;
  onImported: () => void;
  /** Starts immediately with a bundled demo file. */
  demo?: 'round-1.bcfzip' | 'round-2.bcfzip';
  onDemoConsumed?: () => void;
}

const FIELD_LABEL: Record<FieldKey, string> = {
  title: 'Title',
  description: 'Description',
  status: 'Status',
  priority: 'Priority',
  assignee: 'Assignee',
  dueDate: 'Due date',
  labels: 'Labels',
  type: 'Type',
};

function DropZone({ onFile, accept, label, hint }: { onFile: (f: File) => void; accept: string; label: string; hint: string }) {
  const [over, setOver] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      onClick={() => input.current?.click()}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); // Space would scroll the page
        input.current?.click();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
      style={{
        border: `2px dashed ${over ? token('color.border.brand', '#0C66E4') : colors.border}`,
        background: over ? token('color.background.selected', '#E9F2FF') : colors.sunken,
        borderRadius: 8,
        padding: space.xl,
        textAlign: 'center',
        cursor: 'pointer',
        transition: 'background 120ms',
      }}
    >
      <div style={{ fontSize: 28, marginBottom: space.s }} aria-hidden>
        ⬆
      </div>
      <div style={{ font: token('font.heading.small', '600 16px/20px sans-serif') }}>{label}</div>
      <div style={{ color: colors.subtle, marginTop: space.xs }}>{hint}</div>
      <input
        ref={input}
        type="file"
        accept={accept}
        aria-hidden
        tabIndex={-1}
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

function ChangeList({ changes, chosen, onToggle }: { changes: FieldChange[]; chosen: FieldKey[]; onToggle: (f: FieldKey, on: boolean) => void }) {
  return (
    <Stack gap="xs">
      {changes.map((c) => (
        <Row key={c.field} gap="xs" wrap>
          {c.conflict ? (
            <Checkbox
              isChecked={chosen.includes(c.field)}
              onChange={(e) => onToggle(c.field, e.target.checked)}
              label={
                <span>
                  <Lozenge appearance="moved">Conflict</Lozenge> {FIELD_LABEL[c.field]}: overwrite Jira “{c.from ?? '—'}” with “{c.to ?? '—'}”
                </span>
              }
            />
          ) : (
            <span>
              <strong>{FIELD_LABEL[c.field]}</strong>: <Muted>{c.from || '—'}</Muted> → {c.to || '—'}
            </span>
          )}
        </Row>
      ))}
    </Stack>
  );
}

function Preview({
  parsed,
  plan,
  onBack,
  onRun,
}: {
  parsed: ParsedFile;
  plan: Plan;
  onBack: () => void;
  onRun: (applyFields: Map<string, FieldKey[]>, closeKeys: string[], skipAttachments: boolean) => void;
}) {
  const groups = {
    new: plan.entries.filter((e) => e.kind === 'new'),
    changed: plan.entries.filter((e) => e.kind === 'changed'),
    unchanged: plan.entries.filter((e) => e.kind === 'unchanged'),
  };
  const [apply, setApply] = React.useState(() => new Map(groups.changed.map((e) => [e.guid, defaultApplyFields(e)])));
  const [close, setClose] = React.useState<Set<string>>(new Set());
  const [skipAttachments, setSkipAttachments] = React.useState(false);
  const conflicts = groups.changed.reduce((n, e) => n + e.changes.filter((c) => c.conflict).length, 0);

  const thumb = (guid: string): React.ReactNode => (
    <BytesImage bytes={parsed.topics.get(guid)?.viewpoints[0]?.snapshot} alt="" style={{ width: 72, height: 45 }} />
  );
  const head = (withChanges: boolean) => ({
    cells: [
      { key: 'img', content: '', width: 10 },
      { key: 'title', content: 'Topic', isSortable: true, width: withChanges ? 32 : 50 },
      { key: 'storey', content: 'Storey', isSortable: true, width: 12 },
      { key: 'disc', content: 'Discipline', width: 16 },
      { key: 'status', content: 'BCF status', width: 12 },
      ...(withChanges ? [{ key: 'changes', content: 'Changes', width: 30 }] : []),
    ],
  });
  const rows = (list: PlanEntry[], withChanges: boolean) =>
    list.map((e) => ({
      key: e.guid,
      cells: [
        { key: 'img', content: thumb(e.guid) },
        {
          key: 'title',
          content: (
            <Stack gap="xs">
              <span>{e.title}</span>
              {e.issueKey && <Muted small>{e.issueKey}</Muted>}
            </Stack>
          ),
        },
        { key: 'storey', content: e.storey ?? <Muted>—</Muted> },
        { key: 'disc', content: disciplineLozenge(e.discipline) ?? <Muted>—</Muted> },
        { key: 'status', content: bcfStatusLozenge(e.topicStatus) ?? <Muted>—</Muted> },
        ...(withChanges
          ? [
              {
                key: 'changes',
                content: (
                  <Stack gap="xs">
                    <ChangeList
                      changes={e.changes}
                      chosen={apply.get(e.guid) ?? []}
                      onToggle={(f, on) =>
                        setApply((m) => {
                          const next = new Map(m);
                          const cur = new Set(next.get(e.guid) ?? []);
                          if (on) cur.add(f);
                          else cur.delete(f);
                          next.set(e.guid, [...cur]);
                          return next;
                        })
                      }
                    />
                    {e.newComments > 0 && <span>+ {plural(e.newComments, 'new comment')}</span>}
                    {e.newViewpoints > 0 && <span>+ {plural(e.newViewpoints, 'new viewpoint')}</span>}
                  </Stack>
                ),
              },
            ]
          : []),
      ],
    }));

  const total = groups.new.length + groups.changed.length;
  return (
    <Stack gap="l">
      <Row justify="space-between">
        <Stack gap="xs">
          <Heading size="medium">Preview: {parsed.fileName}</Heading>
          <Muted>
            BCF {parsed.archive.version} · {plural(parsed.payloads.length, 'topic')}
            {parsed.archive.project?.name ? ` · ${parsed.archive.project.name}` : ''}
            {parsed.indexSize > 0 ? ` · element index with ${parsed.indexSize} elements` : ''}
          </Muted>
        </Stack>
        <Row>
          <Button onClick={onBack}>Back</Button>
          <Button appearance="primary" onClick={() => onRun(apply, [...close], skipAttachments)} isDisabled={total === 0 && close.size === 0 && !groups.unchanged.some((e) => e.refresh)}>
            {total === 0 && close.size === 0 ? 'Nothing to import' : `Import ${plural(total, 'topic')}${close.size ? ` and close ${close.size}` : ''}`}
          </Button>
        </Row>
      </Row>
      <Row gap="m" align="stretch">
        <Stat label="New" value={groups.new.length} tone="brand" hint="will be created" />
        <Stat label="Changed" value={groups.changed.length} hint={conflicts ? `${plural(conflicts, 'conflict')} to review` : 'differences only'} />
        <Stat label="Unchanged" value={groups.unchanged.length} hint="skipped" />
        <Stat label="Not in this file" value={plan.missing.length} tone={plan.missing.length ? 'danger' : undefined} hint="open in Jira" />
      </Row>
      {parsed.warnings.length > 0 && (
        <SectionMessage appearance="warning" title={`${plural(parsed.warnings.length, 'warning')} while reading the file`}>
          <ul style={{ margin: 0, paddingLeft: 20, maxHeight: 120, overflow: 'auto' }}>
            {parsed.warnings.slice(0, 30).map((w, i) => (
              <li key={i}>
                {w.message}
                {w.path ? <Muted small> ({w.path})</Muted> : null}
              </li>
            ))}
          </ul>
        </SectionMessage>
      )}
      {plan.unmappedUsers.length > 0 && (
        <SectionMessage appearance="information" title="Some assignees are not Jira users">
          <p>
            {plan.unmappedUsers.join(', ')} will be left unassigned. Map e-mail addresses to Jira users in the project settings (Clashflow
            settings → Users).
          </p>
        </SectionMessage>
      )}
      <Tabs id="preview-tabs">
        <TabList>
          <Tab>New ({groups.new.length})</Tab>
          <Tab>Changed ({groups.changed.length})</Tab>
          <Tab>Unchanged ({groups.unchanged.length})</Tab>
          <Tab>Not in file ({plan.missing.length})</Tab>
        </TabList>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.m }}>
            <DynamicTable head={head(false)} rows={rows(groups.new, false)} rowsPerPage={20} emptyView={<Muted>No new topics.</Muted>} />
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.m }}>
            {conflicts > 0 && (
              <SectionMessage appearance="discovery" title="Review conflicts">
                <p>These fields were edited in Jira after the last import and also changed in BCF. Jira keeps its value unless you tick the box.</p>
              </SectionMessage>
            )}
            <DynamicTable head={head(true)} rows={rows(groups.changed, true)} rowsPerPage={20} emptyView={<Muted>No changed topics.</Muted>} />
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.m }}>
            <DynamicTable head={head(false)} rows={rows(groups.unchanged, false)} rowsPerPage={20} emptyView={<Muted>No unchanged topics.</Muted>} />
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.m }}>
            <Stack gap="s">
              <Muted>
                These issues are open in Jira but their topic is not in this file. Coordination tools often drop resolved clashes. Tick the ones to close; the
                rest stay as they are.
              </Muted>
              {plan.missing.length > 1 && (
                <Checkbox
                  label="Select all"
                  isChecked={close.size === plan.missing.length}
                  onChange={(e) => setClose(e.target.checked ? new Set(plan.missing.map((m) => m.key)) : new Set())}
                />
              )}
              <DynamicTable
                head={{ cells: [{ key: 'c', content: 'Close', width: 8 }, { key: 'k', content: 'Issue', width: 12 }, { key: 't', content: 'Summary' }, { key: 's', content: 'Status', width: 14 }] }}
                rows={plan.missing.map((m) => ({
                  key: m.key,
                  cells: [
                    {
                      key: 'c',
                      content: (
                        <Checkbox
                          aria-label={`Close ${m.key}`}
                          isChecked={close.has(m.key)}
                          onChange={(e) =>
                            setClose((s) => {
                              const n = new Set(s);
                              if (e.target.checked) n.add(m.key);
                              else n.delete(m.key);
                              return n;
                            })
                          }
                        />
                      ),
                    },
                    { key: 'k', content: m.key },
                    { key: 't', content: m.title },
                    { key: 's', content: m.status },
                  ],
                }))}
                emptyView={<Muted>Every open BCF issue is still in this file.</Muted>}
              />
            </Stack>
          </div>
        </TabPanel>
      </Tabs>
      <Row gap="xs">
        <Toggle id="skip-attachments" isChecked={!skipAttachments} onChange={() => setSkipAttachments((v) => !v)} label="Attach snapshots and viewpoints" />
        <label htmlFor="skip-attachments">
          Attach snapshots and viewpoint files{' '}
          <Muted small>{skipAttachments ? '(off: faster import, no images on the issues)' : '(recommended)'}</Muted>
        </label>
      </Row>
    </Stack>
  );
}

const PHASE_LABEL: Record<ProgressEvent['phase'], string> = {
  starting: 'Starting import…',
  issues: 'Creating and updating issues',
  attachments: 'Attaching snapshots and viewpoints',
  finishing: 'Finishing up',
  done: 'Done',
};

/** " Took 1 min 42 s." from the import record timestamps (includes attachment uploads). */
/** Largest BCF file read in the browser (snapshots make real files 5–50 MB). */
const MAX_FILE_BYTES = 200 * 1048576;

function duration(from: string, to: string | undefined): string {
  if (!to) return '';
  const sec = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return ` Took ${sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`}.`;
}

function Report({ parsed, outcome, projectKey, onAgain }: { parsed: ParsedFile; outcome: RunOutcome; projectKey: string; onAgain: () => void }) {
  const { record } = outcome;
  const c = record.counts;
  const failed = outcome.results.filter((r) => r.status === 'failed');
  return (
    <Stack gap="l">
      <SectionMessage appearance={failed.length ? 'warning' : 'success'} title={`Imported ${parsed.fileName}`}>
        <p>
          {c.new} created, {c.updated} updated, {c.resolved} resolved, {c.closed} closed, {c.unchanged} unchanged
          {c.failed ? `, ${c.failed} failed` : ''}.{duration(record.at, record.finishedAt)}
        </p>
      </SectionMessage>
      <Row gap="m" align="stretch">
        <Stat label="Created" value={c.new} tone="brand" />
        <Stat label="Updated" value={c.updated} />
        <Stat label="Resolved" value={c.resolved + c.closed} tone="success" />
        <Stat label="Unchanged" value={c.unchanged} />
        {c.failed > 0 && <Stat label="Failed" value={c.failed} tone="danger" />}
      </Row>
      <Row>
        <Button appearance="primary" onClick={() => openJql(`project = ${projectKey} AND bcfImport = "${record.importId}" ORDER BY key ASC`)}>
          View issues from this import
        </Button>
        <Button onClick={() => openJql(`project = ${projectKey} AND labels = bcf ORDER BY updated DESC`)}>All BCF issues</Button>
        <Button appearance="subtle" onClick={onAgain}>
          Import another file
        </Button>
      </Row>
      {record.unmappedUsers.length > 0 && (
        <SectionMessage appearance="information" title="Unassigned because no Jira user was found">
          <p>{record.unmappedUsers.join(', ')}</p>
        </SectionMessage>
      )}
      {failed.length > 0 && (
        <SectionMessage appearance="error" title="Topics that could not be imported">
          <ul style={{ margin: 0, paddingLeft: 20 }}>
            {failed.slice(0, 20).map((f) => (
              <li key={f.guid}>
                {parsed.topics.get(f.guid)?.title ?? f.guid}: {f.error}
              </li>
            ))}
          </ul>
          <p>Run the same import again to retry: finished topics are not duplicated.</p>
        </SectionMessage>
      )}
      {outcome.attachmentWarnings.length > 0 && (
        <SectionMessage appearance="warning" title="Some attachments were not added">
          <ul style={{ margin: 0, paddingLeft: 20, maxHeight: 140, overflow: 'auto' }}>
            {outcome.attachmentWarnings.slice(0, 20).map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </SectionMessage>
      )}
    </Stack>
  );
}

export function ImportWizard({ projectKey, settings, onImported, demo, onDemoConsumed }: ImportWizardProps) {
  const [step, setStep] = React.useState<Step>({ kind: 'select' });
  const [index, setIndex] = React.useState<{ name: string; data: ElementIndex }>();
  const indexInput = React.useRef<HTMLInputElement>(null);

  const start = React.useCallback(
    async (fileName: string, load: () => Promise<Uint8Array>, idx: ElementIndex | undefined) => {
      try {
        setStep({ kind: 'planning', label: `Reading ${fileName}…`, done: 0, total: 0 });
        const parsed = await parseFile(fileName, await load(), idx, settings);
        if (parsed.payloads.length === 0) {
          setStep({ kind: 'select', error: `${fileName} contains no topics.` });
          return;
        }
        setStep({ kind: 'planning', label: 'Comparing with Jira…', done: 0, total: parsed.payloads.length });
        const plan = await planAll(parsed, (done, total) => setStep({ kind: 'planning', label: 'Comparing with Jira…', done, total }));
        setStep({ kind: 'preview', parsed, plan });
      } catch (e) {
        setStep({ kind: 'select', error: humanBcfError(e) });
      }
    },
    [settings],
  );

  const startDemo = React.useCallback(
    async (name: 'round-1.bcfzip' | 'round-2.bcfzip') => {
      try {
        const res = await fetch('./demo/element-index.json');
        const idx = parseIndexFile(await res.text());
        setIndex({ name: 'element-index.json (demo)', data: idx });
        await start(name, () => fetchDemoFile(name), idx);
      } catch (e) {
        setStep({ kind: 'select', error: errorText(e) });
      }
    },
    [start],
  );

  React.useEffect(() => {
    if (demo) {
      onDemoConsumed?.();
      void startDemo(demo);
    }
  }, [demo, onDemoConsumed, startDemo]);

  if (step.kind === 'planning') {
    return (
      <Card padding="l">
        <Stack gap="s">
          <Heading size="small">{step.label}</Heading>
          <ProgressBar value={step.total ? step.done / step.total : 0} isIndeterminate={!step.total} ariaLabel={step.label} />
          {step.total > 0 && <Muted small>{`${step.done} / ${step.total} topics`}</Muted>}
        </Stack>
      </Card>
    );
  }
  if (step.kind === 'preview') {
    return (
      <Preview
        parsed={step.parsed}
        plan={step.plan}
        onBack={() => setStep({ kind: 'select' })}
        onRun={(applyFields, closeKeys, skipAttachments) => {
          const parsed = step.parsed;
          setStep({ kind: 'running', parsed, progress: { phase: 'starting', done: 0, total: 1 } });
          runImport(parsed, step.plan, { applyFields, closeKeys, skipAttachments }, (progress) => setStep({ kind: 'running', parsed, progress }))
            .then((outcome) => {
              setStep({ kind: 'report', parsed, outcome });
              onImported();
            })
            .catch((e: unknown) => setStep({ kind: 'select', error: `Import stopped: ${errorText(e)}. Run it again to continue; nothing is duplicated.` }));
        }}
      />
    );
  }
  if (step.kind === 'running') {
    const p = step.progress;
    return (
      <Card padding="l">
        <Stack gap="s">
          <Heading size="small">{PHASE_LABEL[p.phase]}</Heading>
          <ProgressBar value={p.total ? p.done / p.total : 0} isIndeterminate={p.phase === 'starting' || p.phase === 'finishing'} ariaLabel={PHASE_LABEL[p.phase]} />
          <Muted small>{p.phase === 'issues' ? `${p.done} / ${p.total} topics` : p.phase === 'attachments' ? `${p.done} / ${p.total} issues` : ' '}</Muted>
          <Muted small>Keep this page open until the import finishes.</Muted>
        </Stack>
      </Card>
    );
  }
  if (step.kind === 'report') {
    return <Report parsed={step.parsed} outcome={step.outcome} projectKey={projectKey} onAgain={() => setStep({ kind: 'select' })} />;
  }

  return (
    <Stack gap="l">
      {step.error && <ErrorMessage error={step.error} title="The file could not be imported" />}
      <Row gap="m" align="stretch">
        <div style={{ flex: '2 1 360px' }}>
          <DropZone
            accept=".bcf,.bcfzip,.zip"
            label="Drop a BCF file here, or click to choose"
            hint="BCF 2.0, 2.1 or 3.0 (.bcf / .bcfzip) from Navisworks, Solibri, BIMcollab, Revit…"
            onFile={(f) =>
              f.size > MAX_FILE_BYTES
                ? setStep({ kind: 'select', error: `${f.name} is ${Math.round(f.size / 1048576)} MB. The limit is ${MAX_FILE_BYTES / 1048576} MB: split the clash report into smaller BCF files.` })
                : void start(f.name, async () => new Uint8Array(await f.arrayBuffer()), index?.data)
            }
          />
        </div>
        <Card style={{ flex: '1 1 260px' }}>
          <Stack gap="s">
            <Heading size="xsmall">Element index (optional)</Heading>
            <Muted small>
              Adds storey and discipline from your IFC model. Create it with <code>tools/ifc-index.py</code>; the IFC never leaves your computer.
            </Muted>
            {index ? (
              <Row>
                <Lozenge appearance="success">{`${Object.keys(index.data).length} elements`}</Lozenge>
                <Muted small>{index.name}</Muted>
                <Button appearance="subtle" spacing="compact" onClick={() => setIndex(undefined)}>
                  Remove
                </Button>
              </Row>
            ) : (
              <div>
                <input
                  ref={indexInput}
                  type="file"
                  accept=".json"
                  aria-label="Element index JSON"
                  style={{ display: 'none' }}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    try {
                      setIndex({ name: f.name, data: parseIndexFile(await f.text()) });
                    } catch (err) {
                      setStep({ kind: 'select', error: errorText(err) });
                    }
                  }}
                />
                <Button onClick={() => indexInput.current?.click()}>Choose element index (.json)</Button>
              </div>
            )}
          </Stack>
        </Card>
      </Row>
      <Card>
        <Row justify="space-between">
          <Stack gap="xs">
            <Heading size="xsmall">No BCF file at hand?</Heading>
            <Muted small>Two coordination rounds of a fictional hospital project, one week apart.</Muted>
          </Stack>
          <Row>
            <Button onClick={() => void startDemo('round-1.bcfzip')}>Load demo round 1</Button>
            <Button onClick={() => void startDemo('round-2.bcfzip')}>Load demo round 2</Button>
          </Row>
        </Row>
      </Card>
    </Stack>
  );
}
