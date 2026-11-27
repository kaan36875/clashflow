import React from 'react';
import Button from '@atlaskit/button/new';
import DynamicTable from '@atlaskit/dynamic-table';
import Lozenge from '@atlaskit/lozenge';
import Modal, { ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition } from '@atlaskit/modal-dialog';
import Heading from '@atlaskit/heading';
import type { ImportListItem, ImportRecord } from '@shared/domain/contract';
import { call, openIssue, openJql } from '../api';
import { ErrorMessage, Loading, Muted, Row, Stack, formatDate, useAsync } from '../components/ui';

function ItemList({ title, items, appearance }: { title: string; items: ImportListItem[]; appearance: 'new' | 'success' | 'inprogress' | 'default' }) {
  if (items.length === 0) return null;
  return (
    <Stack gap="xs">
      <Row>
        <Heading size="xsmall">{title}</Heading>
        <Lozenge appearance={appearance}>{String(items.length)}</Lozenge>
      </Row>
      <ul style={{ margin: 0, paddingLeft: 20 }}>
        {items.map((i) => (
          <li key={`${title}-${i.key}`}>
            <Button appearance="subtle" spacing="compact" onClick={() => openIssue(i.key)}>
              {i.key}
            </Button>{' '}
            {i.title}
            {i.detail ? <Muted small> — {i.detail}</Muted> : null}
          </li>
        ))}
      </ul>
    </Stack>
  );
}

export function HistoryTab({ projectKey, refreshKey }: { projectKey: string; refreshKey: number }) {
  const { data, error, loading, reload } = useAsync(() => call<ImportRecord[]>('listImports'), [refreshKey]);
  const [selected, setSelected] = React.useState<ImportRecord>();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  const rows = (data ?? []).map((r) => ({
    key: r.importId,
    onClick: () => setSelected(r),
    cells: [
      { key: 'at', content: formatDate(r.at, true) },
      { key: 'file', content: r.fileName },
      {
        key: 'counts',
        content: (
          <Row gap="xs">
            <Lozenge appearance="new">{`${r.counts.new} new`}</Lozenge>
            <Lozenge appearance="inprogress">{`${r.counts.updated} updated`}</Lozenge>
            <Lozenge appearance="success">{`${r.counts.resolved + r.counts.closed} resolved`}</Lozenge>
            <Lozenge>{`${r.counts.unchanged} unchanged`}</Lozenge>
            {r.counts.failed > 0 && <Lozenge appearance="removed">{`${r.counts.failed} failed`}</Lozenge>}
          </Row>
        ),
      },
      { key: 'status', content: r.status === 'done' ? <Lozenge appearance="success">done</Lozenge> : <Lozenge appearance="moved">incomplete</Lozenge> },
      {
        key: 'open',
        content: (
          <Button spacing="compact" onClick={() => setSelected(r)}>
            Details
          </Button>
        ),
      },
    ],
  }));
  return (
    <Stack gap="m">
      <Muted>Every BCF import is a coordination round. Open one to see exactly what it changed.</Muted>
      <DynamicTable
        head={{
          cells: [
            { key: 'at', content: 'When', width: 18 },
            { key: 'file', content: 'File', width: 22 },
            { key: 'counts', content: 'Changes', width: 42 },
            { key: 'status', content: 'Status', width: 8 },
            { key: 'open', content: '', width: 10 },
          ],
        }}
        rows={rows}
        rowsPerPage={15}
        emptyView={<Muted>No imports yet.</Muted>}
      />
      <ModalTransition>
        {selected && (
          <Modal onClose={() => setSelected(undefined)} width="large">
            <ModalHeader>
              <ModalTitle>
                {selected.fileName} · {formatDate(selected.at, true)}
              </ModalTitle>
            </ModalHeader>
            <ModalBody>
              <Stack gap="m">
                <Muted>
                  BCF {selected.bcfVersion} · {selected.totalTopics} topics · {selected.counts.unchanged} unchanged
                  {selected.warnings ? ` · ${selected.warnings} file warnings` : ''}
                </Muted>
                <ItemList title="New" items={selected.created} appearance="new" />
                <ItemList title="Resolved" items={selected.resolved} appearance="success" />
                <ItemList title="Closed (not in file)" items={selected.closed} appearance="success" />
                <ItemList title="Updated" items={selected.updated.filter((u) => !selected.resolved.some((r) => r.key === u.key))} appearance="inprogress" />
                {selected.unmappedUsers.length > 0 && <Muted>Assignees not found: {selected.unmappedUsers.join(', ')}</Muted>}
                {selected.failures.length > 0 && (
                  <Stack gap="xs">
                    <Heading size="xsmall">Failures</Heading>
                    <ul style={{ margin: 0, paddingLeft: 20 }}>
                      {selected.failures.map((f, i) => (
                        <li key={i}>
                          {f.title}: {f.error}
                        </li>
                      ))}
                    </ul>
                  </Stack>
                )}
              </Stack>
            </ModalBody>
            <ModalFooter>
              <Button onClick={() => openJql(`project = ${projectKey} AND bcfImport = "${selected.importId}"`)}>Issues last touched by this round</Button>
              <Button appearance="primary" onClick={() => setSelected(undefined)}>
                Close
              </Button>
            </ModalFooter>
          </Modal>
        )}
      </ModalTransition>
    </Stack>
  );
}
