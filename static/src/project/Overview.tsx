import React from 'react';
import Button from '@atlaskit/button/new';
import Heading from '@atlaskit/heading';
import Lozenge from '@atlaskit/lozenge';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import SectionMessage, { SectionMessageAction } from '@atlaskit/section-message';
import Textfield from '@atlaskit/textfield';
import { token } from '@atlaskit/tokens';
import { rovo } from '@forge/bridge';
import type { Overview as OverviewData, ReportResult } from '@shared/domain/contract';
import { call, errorText, openJql, openUrl } from '../api';
import { Card, ErrorMessage, Muted, Row, SectionTitle, Stack, Stat, colors, formatDate, plural, space } from '../components/ui';

const AGENT = { agentKey: 'coordination-agent', agentName: 'BIM Coordination Assistant' };

function cellJql(projectKey: string, storey: string, discipline: string): string {
  const parts = [`project = ${projectKey}`, 'labels = bcf', 'statusCategory != Done'];
  parts.push(storey === 'No storey' ? 'bcfStorey is EMPTY' : `bcfStorey = "${storey}"`);
  parts.push(discipline === 'No discipline' ? 'bcfDiscipline is EMPTY' : `bcfDiscipline = "${discipline}"`);
  return `${parts.join(' AND ')} ORDER BY priority DESC`;
}

function heat(open: number, max: number): string {
  if (open === 0) return token('color.background.success.subtle', '#DCFFF1');
  const t = open / Math.max(1, max);
  if (t > 0.66) return token('color.background.danger', '#FFECEB');
  if (t > 0.33) return token('color.background.warning', '#FFF7D6');
  return token('color.background.information', '#E9F2FF');
}

function Matrix({ ov }: { ov: OverviewData }) {
  const max = Math.max(0, ...ov.storeys.flatMap((s) => ov.disciplines.map((d) => ov.matrix[s]?.[d]?.open ?? 0)));
  const th: React.CSSProperties = { textAlign: 'left', padding: space.s, color: colors.subtle, font: token('font.body.small', '12px/16px sans-serif'), borderBottom: `2px solid ${colors.border}` };
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: 4, width: '100%' }}>
        <thead>
          <tr>
            <th style={th}>Storey</th>
            {ov.disciplines.map((d) => (
              <th key={d} style={th}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...ov.storeys].reverse().map((s) => (
            <tr key={s}>
              <th scope="row" style={{ ...th, borderBottom: 'none', color: colors.text, whiteSpace: 'nowrap' }}>
                {s}
              </th>
              {ov.disciplines.map((d) => {
                const c = ov.matrix[s]?.[d];
                if (!c) return <td key={d} style={{ padding: space.s, color: colors.subtlest, textAlign: 'center' }}>·</td>;
                return (
                  <td key={d} style={{ padding: 0 }}>
                    <button
                      type="button"
                      onClick={() => openJql(cellJql(ov.projectKey, s, d))}
                      title={`${c.open} open of ${c.total} — open in Jira`}
                      aria-label={`${s}, ${d}: ${c.open} open of ${c.total}`}
                      style={{
                        width: '100%',
                        minWidth: 90,
                        border: 'none',
                        borderRadius: 6,
                        padding: `${space.s} ${space.m}`,
                        background: heat(c.open, max),
                        cursor: 'pointer',
                        textAlign: 'left',
                        color: colors.text,
                      }}
                    >
                      <span style={{ font: token('font.heading.medium', '600 20px/24px sans-serif') }}>{c.open}</span>
                      <span style={{ color: colors.subtle }}> / {c.total}</span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <Muted small>Open / total BCF issues. Click a cell to see the issues in Jira.</Muted>
    </div>
  );
}

function ReportButton({ projectKey }: { projectKey: string }) {
  const [open, setOpen] = React.useState(false);
  const [space_, setSpace] = React.useState(() => localStorage.getItem('clashflow.space') ?? '');
  const [title, setTitle] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<ReportResult>();
  const [error, setError] = React.useState<string>();
  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(undefined);
    try {
      localStorage.setItem('clashflow.space', space_.trim());
      setResult(await call<ReportResult>('createReport', { spaceKey: space_.trim(), ...(title.trim() ? { title: title.trim() } : {}) }));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>Generate coordination report</Button>
      <ModalTransition>
        {open && (
          <Modal onClose={() => setOpen(false)}>
            <ModalHeader>
              <ModalTitle>Coordination meeting report</ModalTitle>
            </ModalHeader>
            <ModalBody>
              {result ? (
                <SectionMessage appearance="success" title="Report created" actions={[<SectionMessageAction key="open" onClick={() => openUrl(result.url)}>Open in Confluence</SectionMessageAction>]}>
                  <p>{result.title}</p>
                </SectionMessage>
              ) : (
                <Stack gap="m">
                  <Muted>Creates a Confluence page with summary numbers, the storey × discipline table, new, resolved and overdue issues, and a live Jira issue list for {projectKey}.</Muted>
                  <label>
                    <div style={{ marginBottom: space.xs }}>Confluence space key</div>
                    <Textfield value={space_} onChange={(e) => setSpace((e.target as HTMLInputElement).value)} placeholder="e.g. COORD" autoFocus />
                  </label>
                  <label>
                    <div style={{ marginBottom: space.xs }}>Page title (optional)</div>
                    <Textfield value={title} onChange={(e) => setTitle((e.target as HTMLInputElement).value)} placeholder={`Coordination meeting – ${projectKey} – ${new Date().toISOString().slice(0, 10)}`} />
                  </label>
                  {error && <ErrorMessage error={error} title="The report could not be created" />}
                </Stack>
              )}
            </ModalBody>
            <ModalFooter>
              <Button appearance="subtle" onClick={() => setOpen(false)}>
                {result ? 'Close' : 'Cancel'}
              </Button>
              {!result && (
                <Button appearance="primary" isLoading={busy} isDisabled={!space_.trim()} onClick={() => void submit()}>
                  Create page
                </Button>
              )}
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </>
  );
}

function AskAgent({ projectKey }: { projectKey: string }) {
  const [enabled, setEnabled] = React.useState(false);
  React.useEffect(() => {
    rovo.isEnabled().then(setEnabled, () => setEnabled(false));
  }, []);
  if (!enabled) return null;
  return (
    <Button
      appearance="discovery"
      onClick={() =>
        void rovo.open({ type: 'forge', ...AGENT, prompt: `What changed in project ${projectKey} since the last coordination round?` }).catch(() => undefined)
      }
    >
      Ask the coordination assistant
    </Button>
  );
}

export function Onboarding({ onDemo, onImport }: { onDemo: () => void; onImport: () => void }) {
  const step = (n: number, title: string, body: React.ReactNode, action?: React.ReactNode) => (
    <Card style={{ flex: '1 1 240px' }} padding="l">
      <Stack gap="s">
        <div
          aria-hidden
          style={{ width: 28, height: 28, borderRadius: 14, background: colors.brand, color: token('color.text.inverse', '#fff'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 }}
        >
          {n}
        </div>
        <Heading size="small">{title}</Heading>
        <div style={{ color: colors.subtle }}>{body}</div>
        {action}
      </Stack>
    </Card>
  );
  return (
    <Stack gap="l">
      <Stack gap="xs">
        <Heading size="large">BIM coordination, tracked in Jira</Heading>
        <Muted>Turn clash reports into Jira issues, follow every coordination round, and send decisions back to your modelling tools.</Muted>
      </Stack>
      <Row gap="m" align="stretch">
        {step(1, 'What is BCF?', 'BCF (BIM Collaboration Format) is the open buildingSMART standard for model issues: a title, a snapshot, a camera and the IFC elements involved.')}
        {step(2, 'Try the demo project', 'Loads 25 clashes from a fictional hospital in about 30 seconds.', <Button appearance="primary" onClick={onDemo}>Load demo project</Button>)}
        {step(3, 'Import your own file', 'Use any .bcf or .bcfzip file. Re-import next week’s file to see what changed.', <Button onClick={onImport}>Import a BCF file</Button>)}
      </Row>
      <SectionMessage appearance="information" title="Where do I get a BCF file?">
        <ul style={{ margin: 0, paddingLeft: 20 }}>
          <li>Navisworks: Clash Detective → Results → Report → format “BCF”, or the BCF Manager add-in.</li>
          <li>BIMcollab Zoom / Nexus: Issues → Export → BCF 2.1.</li>
          <li>Solibri: Presentation → Export → BCF file.</li>
          <li>Revit: BIMcollab or BCF Manager add-in → Export.</li>
        </ul>
      </SectionMessage>
    </Stack>
  );
}

export function OverviewTab({ ov, error, loading, reload, onImport }: { ov?: OverviewData; error?: unknown; loading: boolean; reload: () => void; onImport: () => void }) {
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  if (!ov) return null;
  const latest = ov.latestImport;
  return (
    <Stack gap="l" style={{ opacity: loading ? 0.6 : 1 }}>
      <Row justify="space-between">
        <Stack gap="xs">
          <Heading size="medium">Coordination status</Heading>
          <Muted>
            {latest ? `Latest round: ${latest.fileName}, ${formatDate(latest.at, true)}` : 'No BCF import yet'}
            {ov.truncated ? ' · showing the first 1000 issues' : ''}
          </Muted>
        </Stack>
        <Row>
          <AskAgent projectKey={ov.projectKey} />
          <ReportButton projectKey={ov.projectKey} />
          <Button appearance="primary" onClick={onImport}>
            Import BCF
          </Button>
        </Row>
      </Row>
      <Row gap="m" align="stretch">
        <Stat label="Open" value={ov.open + ov.inProgress} tone="brand" hint={`${ov.inProgress} in progress`} />
        <Stat label="New this round" value={ov.newThisRound} />
        <Stat label="Resolved this round" value={ov.resolvedThisRound} tone="success" />
        <Stat label="Overdue" value={ov.overdue} tone={ov.overdue ? 'danger' : undefined} />
        <Stat label="All BCF issues" value={ov.total} hint={`${ov.done} done`} />
      </Row>
      <Card padding="l">
        <SectionTitle actions={<Button appearance="subtle" onClick={() => openJql(`project = ${ov.projectKey} AND labels = bcf AND statusCategory != Done ORDER BY priority DESC`)}>Open all in Jira</Button>}>
          Open issues by storey and discipline
        </SectionTitle>
        {ov.storeys.length > 0 ? <Matrix ov={ov} /> : <Muted>No issues yet.</Muted>}
      </Card>
      {latest && (
        <Card>
          <SectionTitle>Latest round</SectionTitle>
          <Row gap="s">
            <Lozenge appearance="new">{`${latest.counts.new} new`}</Lozenge>
            <Lozenge appearance="inprogress">{`${latest.counts.updated} updated`}</Lozenge>
            <Lozenge appearance="success">{`${latest.counts.resolved + latest.counts.closed} resolved`}</Lozenge>
            <Lozenge>{`${latest.counts.unchanged} unchanged`}</Lozenge>
            {latest.counts.failed > 0 && <Lozenge appearance="removed">{`${latest.counts.failed} failed`}</Lozenge>}
            <Muted small>{plural(latest.totalTopics, 'topic')} in {latest.fileName}</Muted>
          </Row>
        </Card>
      )}
    </Stack>
  );
}
