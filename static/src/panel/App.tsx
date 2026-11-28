import React from 'react';
import Button from '@atlaskit/button/new';
import Heading from '@atlaskit/heading';
import Lozenge from '@atlaskit/lozenge';
import SectionMessage from '@atlaskit/section-message';
import { token } from '@atlaskit/tokens';
import { visInfoXml21 } from '@shared/bcf-core';
import type { IssueBcfResponse } from '@shared/domain/contract';
import type { HistoryEntry, ViewpointRecord } from '@shared/domain/model';
import { call, downloadBlob, errorText, fetchAttachment, getContext } from '../api';
import { ErrorMessage, ImagePlaceholder, Loading, Muted, Row, Stack, bcfStatusLozenge, colors, disciplineLozenge, formatDate, space, useAsync } from '../components/ui';

function useSnapshot(vp: ViewpointRecord | undefined, thumb: string | undefined): { src?: string; full: boolean } {
  const [full, setFull] = React.useState<string>();
  React.useEffect(() => {
    setFull(undefined);
    if (!vp?.snapshotAttachmentId) return undefined;
    let url: string | undefined;
    let alive = true;
    fetchAttachment(vp.snapshotAttachmentId)
      .then((bytes) => {
        if (!alive) return;
        url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: bytes[0] === 0xff ? 'image/jpeg' : 'image/png' }));
        setFull(url);
      })
      .catch(() => undefined); // CSP or permission: keep the thumbnail
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [vp?.snapshotAttachmentId]);
  return full ? { src: full, full: true } : thumb ? { src: thumb, full: false } : { full: false };
}

const CHANGE_LABEL: Record<HistoryEntry['change'], string> = {
  created: 'Created from BCF',
  updated: 'Updated',
  status: 'Status changed',
  comments: 'Comments added',
  viewpoints: 'Viewpoints added',
  closed: 'Resolved / closed',
  exported: 'Exported',
};

function Timeline({ history }: { history: HistoryEntry[] }) {
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {[...history].reverse().map((h, i) => (
        <li key={i} style={{ display: 'flex', gap: space.s, paddingBottom: space.s }}>
          <div aria-hidden style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, flex: 'none', background: h.change === 'closed' ? colors.success : colors.brand }} />
          <div>
            <div>
              <strong>{CHANGE_LABEL[h.change]}</strong>
              {h.detail ? <span style={{ color: colors.subtle }}> · {h.detail}</span> : null}
            </div>
            <Muted small>{formatDate(h.at, true)}</Muted>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ borderTop: `1px solid ${colors.border}`, paddingTop: space.m }}>
      <div style={{ marginBottom: space.s }}>
        <Heading size="xsmall">{title}</Heading>
      </div>
      {children}
    </section>
  );
}

function CopyBox({ text }: { text: string }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = React.useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      ref.current?.select();
      document.execCommand('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Stack gap="xs">
      <textarea
        ref={ref}
        readOnly
        value={text}
        aria-label="IFC GUIDs"
        rows={Math.min(5, text.split('\n').length)}
        style={{ width: '100%', boxSizing: 'border-box', fontFamily: token('font.family.code', 'monospace'), fontSize: 12, padding: space.s, borderRadius: 4, border: `1px solid ${colors.border}`, background: colors.sunken, color: colors.text, resize: 'vertical' }}
      />
      <div>
        <Button spacing="compact" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy GUIDs'}
        </Button>
      </div>
    </Stack>
  );
}

const fmt = (v: [number, number, number]): string => v.map((n) => n.toFixed(2)).join(', ');

function BcfPanel({ data }: { data: IssueBcfResponse }) {
  const p = data.property!;
  const [active, setActive] = React.useState(0);
  const vp = p.viewpoints[active];
  const snap = useSnapshot(vp, vp ? data.thumbs[vp.guid] : undefined);
  const [dlError, setDlError] = React.useState<string>();

  const downloadViewpoint = async (): Promise<void> => {
    if (!vp) return;
    setDlError(undefined);
    try {
      const xml = vp.bcfvAttachmentId
        ? new TextDecoder().decode(await fetchAttachment(vp.bcfvAttachmentId))
        : visInfoXml21(vp.guid, {
            components: { selection: vp.componentsSample.map((g) => ({ ifcGuid: g })), visibility: { defaultVisibility: true, exceptions: [] }, coloring: [] },
            lines: [],
            clippingPlanes: [],
            ...(vp.camera ? { camera: vp.camera } : {}),
          });
      downloadBlob(xml, `${data.issueKey}-${vp.guid}.bcfv`, 'application/xml');
    } catch (e) {
      setDlError(errorText(e));
    }
  };

  const typeCounts = Object.entries(p.typeCounts ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <Stack gap="m" style={{ padding: `${space.s} 0` }}>
      {snap.src ? (
        <img src={snap.src} alt={`Snapshot of ${data.summary}`} style={{ width: '100%', maxWidth: '100%', height: 'auto', maxHeight: 340, objectFit: 'cover', boxSizing: 'border-box', borderRadius: 6, display: 'block', border: `1px solid ${colors.border}` }} />
      ) : (
        <ImagePlaceholder style={{ width: '100%', height: 160 }} label={vp ? 'Snapshot not available' : 'No viewpoint'} />
      )}
      {p.viewpoints.length > 1 && (
        <Row gap="xs" aria-label="Viewpoints">
          {p.viewpoints.map((v, i) => (
            <button
              key={v.guid}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={i === active}
              aria-label={`Viewpoint ${i + 1}`}
              style={{ padding: 0, border: `2px solid ${i === active ? token('color.border.selected', '#0C66E4') : 'transparent'}`, borderRadius: 4, background: 'none', cursor: 'pointer' }}
            >
              {data.thumbs[v.guid] ? <img src={data.thumbs[v.guid]} alt="" style={{ width: 64, height: 40, objectFit: 'cover', borderRadius: 2, display: 'block' }} /> : <ImagePlaceholder style={{ width: 64, height: 40 }} label={String(i + 1)} />}
            </button>
          ))}
        </Row>
      )}
      <Row gap="xs">
        {p.topicType && <Lozenge appearance="moved">{p.topicType}</Lozenge>}
        {bcfStatusLozenge(p.bcfStatus)}
        {p.storey && <Lozenge>{p.storey}</Lozenge>}
        {disciplineLozenge(p.discipline)}
        {p.origin === 'jira' && <Lozenge appearance="new">Created in Jira</Lozenge>}
      </Row>
      <Muted small>
        {p.sourceFile ? `From ${p.sourceFile}` : 'Exported to BCF'}
        {p.author ? ` · raised by ${p.author}` : ''}
        {p.created ? ` on ${formatDate(p.created)}` : ''}
      </Muted>

      <Section title={`Elements (${p.componentCount})`}>
        <Stack gap="s">
          {typeCounts.length > 0 && (
            <Row gap="xs">
              {typeCounts.map(([t, n]) => (
                <Lozenge key={t}>{`${n} × ${t}`}</Lozenge>
              ))}
            </Row>
          )}
          {p.elementNames && p.elementNames.length > 0 && <div>{p.elementNames.join(' · ')}</div>}
          {vp && vp.componentsSample.length > 0 ? <CopyBox text={vp.componentsSample.join('\n')} /> : <Muted small>No IFC elements referenced.</Muted>}
        </Stack>
      </Section>

      <Section title="Camera">
        {vp?.camera ? (
          <Stack gap="xs">
            <div>
              {vp.camera.type === 'perspective' ? `Perspective, field of view ${vp.camera.fov ?? '—'}°` : `Orthogonal, scale ${vp.camera.viewToWorldScale ?? '—'}`}
            </div>
            <Muted small>Position: {fmt(vp.camera.viewPoint)}</Muted>
            <Muted small>Direction: {fmt(vp.camera.direction)}</Muted>
          </Stack>
        ) : (
          <Muted small>No camera in this viewpoint.</Muted>
        )}
        {vp && (
          <div style={{ marginTop: space.s }}>
            <Button spacing="compact" onClick={() => void downloadViewpoint()}>
              Download viewpoint (.bcfv)
            </Button>
          </div>
        )}
        {dlError && <Muted small>{dlError}</Muted>}
      </Section>

      <Section title="Revision history">
        {p.history.length > 0 ? <Timeline history={p.history} /> : <Muted small>No history yet.</Muted>}
      </Section>
      <Muted small>BCF topic {p.topicGuid}</Muted>
    </Stack>
  );
}

export function App() {
  const ctx = useAsync(() => getContext(), []);
  const key = ctx.data?.extension?.issue?.key;
  const data = useAsync(() => (key ? call<IssueBcfResponse>('getIssueBcf', { issueKey: key }) : Promise.resolve(undefined)), [key]);
  if (ctx.loading || data.loading) return <Loading />;
  if (ctx.error) return <ErrorMessage error={ctx.error} />;
  if (data.error) return <ErrorMessage error={data.error} onRetry={data.reload} />;
  if (!data.data) return null;
  if (!data.data.property) {
    return (
      <div style={{ padding: `${space.s} 0` }}>
        <SectionMessage appearance="information" title="Not from BCF">
          <p>This issue was not imported from a BCF file. When you export BCF from the Clashflow project page, it is included as a new topic.</p>
        </SectionMessage>
      </div>
    );
  }
  return <BcfPanel data={data.data} />;
}
