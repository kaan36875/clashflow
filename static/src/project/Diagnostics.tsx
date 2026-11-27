// Phase 0 spikes as a self-test screen: verifies the platform behaviours the
// design depends on, on the site where the app is installed.
import React from 'react';
import Button from '@atlaskit/button/new';
import Lozenge from '@atlaskit/lozenge';
import Textfield from '@atlaskit/textfield';
import Heading from '@atlaskit/heading';
import JSZip from 'jszip';
import { requestJira, rovo } from '@forge/bridge';
import { call, currentUploadMode, downloadBlob, errorText, fetchAttachment, toBase64 } from '../api';
import { Card, Muted, Row, Stack, space } from '../components/ui';

type Status = { state: 'idle' | 'running' | 'ok' | 'fail'; detail?: string };

async function sha256(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A noisy PNG (~300 KB) so compression cannot hide encoding bugs. */
async function testPng(): Promise<Uint8Array> {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 300;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let i = 0; i < img.data.length; i++) img.data[i] = (i * 2654435761) % 251 ^ (Math.random() * 255);
  g.putImageData(img, 0, 0);
  const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

function Result({ s }: { s: Status }) {
  const map = { idle: ['default', 'not run'], running: ['inprogress', 'running'], ok: ['success', 'pass'], fail: ['removed', 'fail'] } as const;
  const [appearance, label] = map[s.state];
  return (
    <Row>
      <Lozenge appearance={appearance}>{label}</Lozenge>
      {s.detail && <Muted small>{s.detail}</Muted>}
    </Row>
  );
}

export function DiagnosticsTab() {
  const [issueKey, setIssueKey] = React.useState('');
  const [a, setA] = React.useState<Status>({ state: 'idle' });
  const [a2, setA2] = React.useState<Status>({ state: 'idle' });
  const [b, setB] = React.useState<Status>({ state: 'idle' });
  const [c, setC] = React.useState<Status>({ state: 'idle' });
  const [d, setD] = React.useState<Status>({ state: 'idle' });
  const [img, setImg] = React.useState<string>();

  const spikeA = async (): Promise<void> => {
    setA({ state: 'running' });
    try {
      const bytes = await testPng();
      const form = new FormData();
      form.append('file', new Blob([bytes as BlobPart], { type: 'image/png' }), 'clashflow-spike-a.png');
      const res = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`, { method: 'POST', headers: { 'X-Atlassian-Token': 'no-check' }, body: form });
      if (!res.ok) throw new Error(`upload returned ${res.status}`);
      const id = ((await res.json()) as Array<{ id: string }>)[0]!.id;
      const back = await fetchAttachment(id);
      const same = (await sha256(bytes)) === (await sha256(back));
      await requestJira(`/rest/api/3/attachment/${id}`, { method: 'DELETE' });
      setA({ state: same ? 'ok' : 'fail', detail: `${bytes.byteLength} bytes up, ${back.byteLength} bytes down, ${same ? 'identical' : 'DIFFERENT'} (test attachment deleted)` });
    } catch (e) {
      setA({ state: 'fail', detail: errorText(e) });
    }
  };

  const spikeA2 = async (): Promise<void> => {
    setA2({ state: 'running' });
    try {
      const bytes = (await testPng()).slice(0, 200_000);
      const r = await call<{ id: string }>('uploadAttachment', { issueKey, fileName: 'clashflow-spike-a2.bin', mimeType: 'application/octet-stream', base64: toBase64(bytes) });
      const back = await fetchAttachment(r.id);
      const same = (await sha256(bytes)) === (await sha256(back));
      await requestJira(`/rest/api/3/attachment/${r.id}`, { method: 'DELETE' });
      setA2({ state: same ? 'ok' : 'fail', detail: `${same ? 'identical' : 'DIFFERENT'} after backend multipart upload (test attachment deleted)` });
    } catch (e) {
      setA2({ state: 'fail', detail: errorText(e) });
    }
  };

  const spikeB = async (): Promise<void> => {
    setB({ state: 'running' });
    try {
      const zip = new JSZip();
      zip.file('bcf.version', '<Version VersionId="2.1" />');
      zip.file('hello/markup.bcf', '<Markup />');
      const bytes = await zip.generateAsync({ type: 'uint8array' });
      const re = await JSZip.loadAsync(bytes);
      const names = Object.keys(re.files);
      downloadBlob(bytes, 'clashflow-spike-b.bcfzip', 'application/octet-stream');
      setB({ state: 'ok', detail: `zip written and re-read (${names.join(', ')}); a download should have started` });
    } catch (e) {
      setB({ state: 'fail', detail: errorText(e) });
    }
  };

  const spikeC = async (): Promise<void> => {
    setC({ state: 'running' });
    try {
      const res = await requestJira(`/rest/api/3/issue/${encodeURIComponent(issueKey)}?fields=attachment`);
      const json = (await res.json()) as { fields?: { attachment?: Array<{ id: string; mimeType: string }> } };
      const att = json.fields?.attachment?.find((x) => x.mimeType.startsWith('image/'));
      if (!att) throw new Error('This issue has no image attachment; import a BCF file first.');
      const bytes = await fetchAttachment(att.id);
      setImg(URL.createObjectURL(new Blob([bytes as BlobPart], { type: att.mimeType })));
      setC({ state: 'ok', detail: `${bytes.byteLength} bytes shown below via blob URL` });
    } catch (e) {
      setC({ state: 'fail', detail: `${errorText(e)} → the issue panel falls back to stored thumbnails` });
    }
  };

  const spikeD = async (): Promise<void> => {
    setD({ state: 'running' });
    try {
      const on = await rovo.isEnabled();
      if (on) await rovo.open({ type: 'forge', agentKey: 'coordination-agent', agentName: 'BIM Coordination Assistant', prompt: 'Summarize the coordination status.' });
      setD({ state: on ? 'ok' : 'fail', detail: on ? 'Rovo is enabled; the agent chat should open' : 'Rovo is not enabled on this site (the rest of the app works without it)' });
    } catch (e) {
      setD({ state: 'fail', detail: errorText(e) });
    }
  };

  const row = (title: string, desc: string, s: Status, run: () => void, needsIssue = false) => (
    <Card>
      <Row justify="space-between" align="flex-start">
        <Stack gap="xs" style={{ flex: '1 1 300px' }}>
          <Heading size="xsmall">{title}</Heading>
          <Muted small>{desc}</Muted>
          <Result s={s} />
        </Stack>
        <Button onClick={run} isDisabled={s.state === 'running' || (needsIssue && !issueKey.trim())}>
          Run
        </Button>
      </Row>
    </Card>
  );

  return (
    <Stack gap="m">
      <Muted>
        Self-tests for platform behaviour on this site. Current attachment upload path: <strong>{currentUploadMode()}</strong>.
      </Muted>
      <label style={{ maxWidth: 320 }}>
        <div style={{ marginBottom: space.xs }}>Issue key for attachment tests</div>
        <Textfield value={issueKey} onChange={(e) => setIssueKey((e.target as HTMLInputElement).value.toUpperCase())} placeholder="e.g. HVMC-1" />
      </label>
      {row('A · Binary upload from the browser', 'Uploads a 300 KB PNG with requestJira + FormData, downloads it and compares SHA-256.', a, () => void spikeA(), true)}
      {row('A2 · Binary upload through the backend', 'Fallback path: base64 → resolver → multipart upload.', a2, () => void spikeA2(), true)}
      {row('B · ZIP in the browser and download', 'Creates a .bcfzip with JSZip and downloads it as a Blob.', b, () => void spikeB())}
      {row('C · Show an attachment image', 'Loads an image attachment through requestJira (redirect=false) as a blob URL.', c, () => void spikeC(), true)}
      {img && <img src={img} alt="Attachment loaded through requestJira" style={{ maxWidth: 360, borderRadius: 4 }} />}
      {row('D · Rovo agent', 'Checks that Rovo is enabled and opens the BIM Coordination Assistant.', d, () => void spikeD())}
    </Stack>
  );
}
