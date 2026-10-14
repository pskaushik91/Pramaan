import { Alert, Badge, Button, Group, Paper, Stack, Tabs, Text, Title } from '@mantine/core';
import { IconArrowLeft, IconFileSpreadsheet } from '@tabler/icons-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { GridRow } from '../../engine';
import { LabelTitleProvider } from '../labelTitle';
import { screenLabels } from '../state/labels';
import { formatCount } from '../state/messages';
import { drillDown, summaryModel } from '../state/results';
import { useAppStore } from '../store';
import { DrillDownPanel } from './results/DrillDownPanel';
import { ResultsGrid } from './results/ResultsGrid';
import { SideLegend } from './results/SideLegend';
import { DataIssuesSection, DuplicatesSection, ExceptionsSection } from './results/Sections';
import { SummaryPanel } from './results/SummaryPanel';

/**
 * The results screen (SPEC §9): the Summary panel at the top, then the results grid and the Duplicates, Exceptions
 * and Data issues sections, one tab each.
 */
export function ResultsView() {
  const run = useAppStore((state) => state.results);
  const back = useAppStore((state) => state.backToSetup);
  const exportResults = useAppStore((state) => state.exportResults);
  const exporting = useAppStore((state) => state.exporting);
  const exportNotice = useAppStore((state) => state.exportNotice);
  const dismissExportNotice = useAppStore((state) => state.dismissExportNotice);
  const [drilled, setDrilled] = useState<GridRow | null>(null);
  const [activeTab, setActiveTab] = useState('grid');
  const tabsTop = useRef<HTMLDivElement>(null);
  const tabChanged = useRef(false);
  const labels = useMemo(() => (run ? screenLabels(run.results.setup) : null), [run]);
  const summary = useMemo(() => (run && labels ? summaryModel(run, labels) : null), [run, labels]);

  // A new run opens at the top of the page, wherever the setup screen was scrolled to when Run was clicked (F21).
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [run]);

  // A chosen tab is shown from the top: the tab bar is brought to the top of the window with the tab's content below,
  // instead of leaving the page wherever the browser puts it when the content's height changes (F21). The card is at
  // least a window tall, so this works for a short tab too.
  useLayoutEffect(() => {
    if (!tabChanged.current) return;
    tabChanged.current = false;
    const toTabs = () => tabsTop.current?.scrollIntoView({ block: 'start' });
    toTabs();
    // The new tab's table lays itself out over the next frames; align again once it has.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(toTabs);
    });
    return () => cancelAnimationFrame(frame);
  }, [activeTab]);
  if (!run || !summary || !labels) return null;
  const { results } = run;

  const tab = (value: string, label: string, count: number) => (
    <Tabs.Tab value={value} rightSection={<Badge size="sm" variant="light" color="gray" circle={count < 10}>{formatCount(count)}</Badge>}>
      {label}
    </Tabs.Tab>
  );

  return (
    <LabelTitleProvider names={results.setup}>
      <Stack gap="lg" data-testid="results-screen">
        <Group justify="space-between" align="flex-end">
          <div>
            <Title order={2} mb={4}>
              Results
            </Title>
            <SideLegend setup={results.setup} />
          </div>
          <Group gap="sm">
            <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={back}>
              Back to setup
            </Button>
            <Button leftSection={<IconFileSpreadsheet size={16} />} onClick={() => void exportResults()} loading={exporting}>
              Export to Excel
            </Button>
          </Group>
        </Group>

        {exportNotice && (
          <Alert
            color={exportNotice.tone === 'error' ? 'red' : 'indigo'}
            variant="light"
            withCloseButton
            onClose={dismissExportNotice}
            data-testid="export-notice"
            data-tone={exportNotice.tone}
          >
            <Text size="sm">{exportNotice.title}</Text>
          </Alert>
        )}

        <SummaryPanel model={summary} labels={labels} />

        <Paper withBorder p="lg" ref={tabsTop} mih="calc(100vh - 32px)" style={{ scrollMarginTop: 16 }} data-testid="results-tabs">
          <Tabs
            value={activeTab}
            onChange={(value) => {
              tabChanged.current = true;
              setActiveTab(value ?? 'grid');
            }}
            keepMounted={false}
          >
            <Tabs.List mb="md">
              {tab('grid', 'Results grid', results.grid.length)}
              {tab('duplicates', 'Duplicates', results.duplicates.length)}
              {tab('exceptions', 'Exceptions', results.exceptions.length)}
              {tab('data-issues', 'Data issues', results.dataIssues.length)}
            </Tabs.List>
            <Tabs.Panel value="grid">
              <ResultsGrid results={results} onDrillDown={setDrilled} />
            </Tabs.Panel>
            <Tabs.Panel value="duplicates">
              <DuplicatesSection results={results} />
            </Tabs.Panel>
            <Tabs.Panel value="exceptions">
              <ExceptionsSection results={results} />
            </Tabs.Panel>
            <Tabs.Panel value="data-issues">
              <DataIssuesSection results={results} />
            </Tabs.Panel>
          </Tabs>
        </Paper>

        <DrillDownPanel drill={drilled ? drillDown(results, drilled, labels) : null} onClose={() => setDrilled(null)} />
      </Stack>
    </LabelTitleProvider>
  );
}
