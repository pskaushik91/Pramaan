import { Alert, Badge, Button, Group, Paper, Stack, Tabs, Text, Title } from '@mantine/core';
import { IconArrowLeft, IconFileSpreadsheet } from '@tabler/icons-react';
import { useMemo, useState } from 'react';
import type { GridRow } from '../../engine';
import { formatCount } from '../state/messages';
import { drillDown, summaryModel } from '../state/results';
import { useAppStore } from '../store';
import { DrillDownPanel } from './results/DrillDownPanel';
import { ResultsGrid } from './results/ResultsGrid';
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
  const summary = useMemo(() => (run ? summaryModel(run) : null), [run]);
  if (!run || !summary) return null;
  const { results } = run;

  const tab = (value: string, label: string, count: number) => (
    <Tabs.Tab value={value} rightSection={<Badge size="sm" variant="light" color="gray" circle={count < 10}>{formatCount(count)}</Badge>}>
      {label}
    </Tabs.Tab>
  );

  return (
    <Stack gap="lg" data-testid="results-screen">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Results</Title>
          <Text size="sm" c="dimmed">
            {results.setup.comparison.file} · {results.setup.comparison.sheet} compared with {results.setup.reference.file} ·{' '}
            {results.setup.reference.sheet}
          </Text>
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

      <SummaryPanel model={summary} />

      <Paper withBorder p="lg">
        <Tabs defaultValue="grid" keepMounted={false}>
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

      <DrillDownPanel drill={drilled ? drillDown(results, drilled) : null} onClose={() => setDrilled(null)} />
    </Stack>
  );
}
