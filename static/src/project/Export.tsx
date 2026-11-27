import React from 'react';
import Button from '@atlaskit/button/new';
import { RadioGroup } from '@atlaskit/radio';
import ProgressBar from '@atlaskit/progress-bar';
import SectionMessage from '@atlaskit/section-message';
import TextArea from '@atlaskit/textarea';
import Heading from '@atlaskit/heading';
import { writeBcf21 } from '@shared/bcf-core';
import type { ExportPage, ExportTopic, ImportRecord } from '@shared/domain/contract';
import { exportArchive, exportTopicToBcf, type ViewpointFiles } from '@shared/domain/export-build';
import { call, callWithRetry, downloadBlob, errorText, fetchAttachment, mapLimit } from '../api';
import { Card, Muted, Stack, plural } from '../components/ui';

type Scope = 'all' | 'open' | 'changed' | 'custom';

function jqlFor(scope: Scope, projectKey: string, custom: string, lastImport?: ImportRecord): string {
  const base = `project = ${projectKey} AND labels = bcf`;
  switch (scope) {
    case 'open':
      return `${base} AND statusCategory != Done ORDER BY key ASC`;
    case 'changed':
      return lastImport ? `${base} AND updated >= "${lastImport.at.slice(0, 16).replace('T', ' ')}" ORDER BY key ASC` : `${base} ORDER BY key ASC`;
    case 'custom':
      return custom.trim();
    default:
      return `${base} ORDER BY key ASC`;
  }
}

interface Progress {
  label: string;
  done: number;
  total: number;
}

export async function exportBcf(jql: string, onProgress: (p: Progress) => void): Promise<{ bytes: Uint8Array; topics: number; warnings: string[] }> {
  const topics: ExportTopic[] = [];
  const warnings: string[] = [];
  let token: string | undefined;
  onProgress({ label: 'Reading issues from Jira…', done: 0, total: 0 });
  do {
    const page: ExportPage = await callWithRetry<ExportPage>('getExportData', { jql, ...(token ? { nextPageToken: token } : {}) });
    topics.push(...page.topics);
    warnings.push(...page.warnings);
    token = page.nextPageToken;
    onProgress({ label: 'Reading issues from Jira…', done: topics.length, total: 0 });
  } while (token);

  let done = 0;
  const bcfTopics = await mapLimit(topics, 4, async (t) => {
    const files = new Map<string, ViewpointFiles>();
    for (const v of t.viewpoints) {
      const f: ViewpointFiles = {};
      try {
        if (v.bcfvAttachmentId) f.bcfvXml = new TextDecoder().decode(await fetchAttachment(v.bcfvAttachmentId));
        if (v.snapshotAttachmentId) f.snapshot = await fetchAttachment(v.snapshotAttachmentId);
      } catch (e) {
        warnings.push(`${t.issueKey}: viewpoint attachment could not be downloaded (${errorText(e)}).`);
      }
      files.set(v.guid, f);
    }
    const r = exportTopicToBcf(t, files);
    warnings.push(...r.warnings);
    done++;
    onProgress({ label: 'Downloading snapshots and viewpoints…', done, total: topics.length });
    return r.topic;
  });
  onProgress({ label: 'Writing BCF 2.1 file…', done: 0, total: 0 });
  return { bytes: await writeBcf21(exportArchive(bcfTopics)), topics: bcfTopics.length, warnings };
}

export function ExportTab({ projectKey, lastImport }: { projectKey: string; lastImport?: ImportRecord }) {
  const [scope, setScope] = React.useState<Scope>('all');
  const [custom, setCustom] = React.useState(`project = ${projectKey} AND labels = bcf`);
  const [progress, setProgress] = React.useState<Progress>();
  const [result, setResult] = React.useState<{ topics: number; warnings: string[]; fileName: string }>();
  const [error, setError] = React.useState<string>();

  const run = async (): Promise<void> => {
    setError(undefined);
    setResult(undefined);
    try {
      const jql = jqlFor(scope, projectKey, custom, lastImport);
      if (!jql) throw new Error('Enter a JQL query.');
      const out = await exportBcf(jql, setProgress);
      if (out.topics === 0) throw new Error('No issues match this scope.');
      const fileName = `coordination-${projectKey}-${new Date().toISOString().slice(0, 10)}.bcfzip`;
      downloadBlob(out.bytes, fileName, 'application/octet-stream');
      setResult({ topics: out.topics, warnings: out.warnings, fileName });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setProgress(undefined);
    }
  };

  return (
    <Stack gap="l">
      <Stack gap="xs">
        <Heading size="medium">Export to BCF 2.1</Heading>
        <Muted>
          Sends Jira decisions back to Navisworks, Solibri, BIMcollab or Revit. Original topic and comment GUIDs are kept, so the tools update their existing
          issues. Issues created in Jira become new topics.
        </Muted>
      </Stack>
      <Card padding="l">
        <Stack gap="m">
          <RadioGroup
            value={scope}
            onChange={(e) => setScope(e.currentTarget.value as Scope)}
            options={[
              { name: 'scope', value: 'all', label: 'All BCF issues' },
              { name: 'scope', value: 'open', label: 'Only open issues' },
              { name: 'scope', value: 'changed', label: lastImport ? `Changed since the last import (${lastImport.at.slice(0, 10)})` : 'Changed since the last import' },
              { name: 'scope', value: 'custom', label: 'Custom JQL (any issues, including ones created in Jira)' },
            ]}
          />
          {scope === 'custom' && <TextArea value={custom} onChange={(e) => setCustom(e.target.value)} minimumRows={2} aria-label="JQL" />}
          <div>
            <Button appearance="primary" onClick={() => void run()} isDisabled={!!progress}>
              Export .bcfzip
            </Button>
          </div>
          {progress && (
            <Stack gap="xs">
              <ProgressBar value={progress.total ? progress.done / progress.total : 0} isIndeterminate={!progress.total} ariaLabel={progress.label} />
              <Muted small>
                {progress.label}
                {progress.done ? ` ${progress.done}${progress.total ? ` / ${progress.total}` : ''}` : ''}
              </Muted>
            </Stack>
          )}
        </Stack>
      </Card>
      {error && (
        <SectionMessage appearance="error" title="Export failed">
          <p>{error}</p>
        </SectionMessage>
      )}
      {result && (
        <SectionMessage appearance="success" title={`Downloaded ${result.fileName}`}>
          <p>{plural(result.topics, 'topic')} exported as BCF 2.1. Re-importing this file into Jira changes nothing (the round trip is idempotent).</p>
          {result.warnings.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {result.warnings.slice(0, 15).map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
        </SectionMessage>
      )}
    </Stack>
  );
}

/** Used by History/Overview to know the last import without another round trip. */
export async function loadLastImport(): Promise<ImportRecord | undefined> {
  const list = await call<ImportRecord[]>('listImports');
  return list[0];
}
