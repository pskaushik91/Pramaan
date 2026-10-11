import { Badge, Button, Group, Paper, ScrollArea, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core';
import { IconArrowLeft } from '@tabler/icons-react';
import { displayText, type GridRow, type Value } from '../../engine';
import { formatCount } from '../state/messages';
import { useAppStore } from '../store';
import { HIGHLIGHT } from '../theme';

const show = (value: Value | null) => (value ? displayText(value) : '');

/** A first results view: the key counts and the results grid. The full results screens build on this. */
export function ResultsView() {
  const run = useAppStore((state) => state.results);
  const back = useAppStore((state) => state.backToSetup);
  if (!run) return null;
  const { results } = run;
  const { summary } = results;
  const columns = results.grid[0]?.columns.map((column) => column.column) ?? Object.keys(summary.mismatchesByColumn);
  const counts: [string, number][] = [
    ['Found', summary.found],
    ['Only in Comparison', summary.onlyInComparison],
    ['Only in Reference', summary.onlyInReference],
    ['Duplicate (excluded)', summary.duplicateExcludedKeys],
    ['Duplicate (not used)', summary.duplicateNotUsedRows],
    ['All Match FALSE', summary.allMatchFalse],
  ];

  return (
    <Stack gap="lg" data-testid="results-screen">
      <Group justify="space-between">
        <Title order={2}>Results</Title>
        <Button variant="default" leftSection={<IconArrowLeft size={16} />} onClick={back}>
          Back to setup
        </Button>
      </Group>
      <SimpleGrid cols={{ base: 2, sm: 3, md: 6 }} spacing="md">
        {counts.map(([label, count]) => (
          <Paper key={label} withBorder p="md" data-testid="results-count" data-label={label}>
            <Text size="xs" c="dimmed">
              {label}
            </Text>
            <Text fw={650} fz="xl" data-testid="results-count-value">
              {formatCount(count)}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>
      <Group gap="xs">
        {Object.entries(summary.mismatchesByColumn).map(([column, count]) => (
          <Badge key={column} variant="light" color={count > 0 ? 'red' : 'gray'} tt="none">
            {column}: {count} mismatches
          </Badge>
        ))}
      </Group>
      <Paper withBorder>
        <ScrollArea type="auto">
          <Table verticalSpacing={6} fz="sm" withColumnBorders striped={false} data-testid="results-grid">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Key</Table.Th>
                <Table.Th>Key Status</Table.Th>
                <Table.Th>Duplicate Note</Table.Th>
                <Table.Th>All Match</Table.Th>
                {columns.flatMap((column) => [
                  <Table.Th key={`${column}_Reference`}>{column}_Reference</Table.Th>,
                  <Table.Th key={`${column}_Comparison`}>{column}_Comparison</Table.Th>,
                  <Table.Th key={`${column}_Match`}>{column}_Match</Table.Th>,
                ])}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {results.grid.map((row) => (
                <GridRowView key={row.compositeKey} row={row} />
              ))}
            </Table.Tbody>
          </Table>
        </ScrollArea>
      </Paper>
    </Stack>
  );
}

function GridRowView({ row }: { row: GridRow }) {
  const only = row.keyStatus === 'Only in Comparison';
  const allMatch = only ? 'Only in Comparison' : row.allMatch ? 'TRUE' : 'FALSE';
  const fill = (text: string) => (text === 'FALSE' ? HIGHLIGHT.false : text === 'Only in Comparison' ? HIGHLIGHT.onlyInComparison : undefined);
  return (
    <Table.Tr data-testid="results-row" data-key={row.key}>
      <Table.Td style={{ whiteSpace: 'pre' }}>{row.key}</Table.Td>
      <Table.Td bg={only ? HIGHLIGHT.onlyInComparison : undefined}>{row.keyStatus}</Table.Td>
      <Table.Td>{row.duplicateNote}</Table.Td>
      <Table.Td bg={fill(allMatch)} data-testid="all-match">
        {allMatch}
      </Table.Td>
      {row.columns.flatMap((column) => {
        const match = column.match === null ? '' : column.match ? 'TRUE' : 'FALSE';
        return [
          <Table.Td key={`${column.column}_r`} style={{ whiteSpace: 'pre' }}>
            {show(column.reference)}
          </Table.Td>,
          <Table.Td key={`${column.column}_c`} style={{ whiteSpace: 'pre' }} data-testid={`${column.column}_Comparison`}>
            {show(column.comparison)}
          </Table.Td>,
          <Table.Td key={`${column.column}_m`} bg={fill(match)}>
            {match}
          </Table.Td>,
        ];
      })}
    </Table.Tr>
  );
}
