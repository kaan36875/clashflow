import React from 'react';
import Tabs, { Tab, TabList, TabPanel } from '@atlaskit/tabs';
import type { Overview } from '@shared/domain/contract';
import type { Settings } from '@shared/domain/guards';
import { defaultSettings } from '@shared/domain/model';
import { call, getContext } from '../api';
import { ErrorMessage, Loading, Stack, space, useAsync } from '../components/ui';
import { ImportWizard } from './ImportWizard';
import { Onboarding, OverviewTab } from './Overview';
import { HistoryTab } from './History';
import { ExportTab } from './Export';
import { DiagnosticsTab } from './Diagnostics';

const TABS = ['overview', 'import', 'history', 'export', 'diagnostics'] as const;
type TabId = (typeof TABS)[number];

export function App() {
  const ctx = useAsync(() => getContext(), []);
  const project = ctx.data?.extension?.project;
  const [refresh, setRefresh] = React.useState(0);
  const overview = useAsync(() => (project ? call<Overview>('getOverview') : Promise.resolve(undefined)), [project?.id, refresh]);
  const settings = useAsync(() => (project ? call<{ settings: Settings }>('getSettings').then((r) => r.settings) : Promise.resolve(defaultSettings())), [project?.id]);
  const [tab, setTab] = React.useState<TabId>('overview');
  const [demo, setDemo] = React.useState<'round-1.bcfzip' | undefined>();

  if (ctx.loading) return <Loading />;
  if (ctx.error || !project) return <ErrorMessage error={ctx.error ?? 'Open Clashflow from a Jira project.'} />;

  const empty = !!overview.data && overview.data.total === 0 && !overview.data.latestImport;
  const goImport = (): void => setTab('import');

  return (
    <div style={{ padding: `${space.m} ${space.l}`, maxWidth: 1400 }}>
      <Tabs id="clashflow-tabs" selected={TABS.indexOf(tab)} onChange={(i) => setTab(TABS[i] ?? 'overview')}>
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Import</Tab>
          <Tab>History</Tab>
          <Tab>Export</Tab>
          <Tab>Diagnostics</Tab>
        </TabList>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.l }}>
            {overview.loading && !overview.data ? (
              <Loading label="Loading coordination status…" />
            ) : empty ? (
              <Onboarding
                onDemo={() => {
                  setDemo('round-1.bcfzip');
                  setTab('import');
                }}
                onImport={goImport}
              />
            ) : (
              <OverviewTab ov={overview.data} error={overview.error} loading={overview.loading} reload={overview.reload} onImport={goImport} />
            )}
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.l }}>
            {settings.data ? (
              <ImportWizard
                projectKey={project.key}
                settings={settings.data}
                demo={demo}
                onDemoConsumed={() => setDemo(undefined)}
                onImported={() => setRefresh((r) => r + 1)}
              />
            ) : settings.error ? (
              <ErrorMessage error={settings.error} onRetry={settings.reload} />
            ) : (
              <Loading />
            )}
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.l }}>
            <HistoryTab projectKey={project.key} refreshKey={refresh} />
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.l }}>
            <Stack gap="m">
              <ExportTab projectKey={project.key} {...(overview.data?.latestImport ? { lastImport: overview.data.latestImport } : {})} />
            </Stack>
          </div>
        </TabPanel>
        <TabPanel>
          <div style={{ width: '100%', paddingTop: space.l }}>
            <DiagnosticsTab />
          </div>
        </TabPanel>
      </Tabs>
    </div>
  );
}
