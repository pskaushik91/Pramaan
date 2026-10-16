import { Alert, Box, Divider, Group, Paper, SimpleGrid, Stack, Table, Text, Title } from '@mantine/core';
import { IconEyeOff } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useLabelTitle } from '../../labelTitle';
import type { SideLabels } from '../../state/labels';
import type { PairLine, SummaryLine, SummaryModel } from '../../state/results';
import { RoleWithTag } from '../SideTag';

/**
 * The Summary panel (SPEC §9.1): row counts per side, key counts, the results (mismatches per compare column, keys
 * where All Match is FALSE, data issues by type), the note that hidden and filtered rows were included, and the run
 * settings, so the result can be traced back.
 */
export function SummaryPanel({ model, labels }: { model: SummaryModel; labels: SideLabels }) {
  const labelTitle = useLabelTitle();
  return (
    <Paper withBorder p="lg" data-testid="summary-panel">
      <Stack gap="lg">
        <Title order={3} fz="lg">
          Summary
        </Title>

        <Block title="Key counts">
          <SimpleGrid cols={{ base: 2, sm: 3, md: 5 }} spacing="sm" data-testid="summary-key-counts">
            {keyTiles(model.keyCounts).map(({ line, subs }) => (
              <Box key={line.label}>
                <Tile group="keys" line={line} />
                {subs.map((sub) => (
                  <SubLine key={sub.label} group="keys" line={sub} />
                ))}
              </Box>
            ))}
          </SimpleGrid>
        </Block>

        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
          <Block title="Row counts">
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="lg">
              {model.rowCounts.map((side) => (
                <Box key={side.side} data-testid="summary-side" data-side={side.side}>
                  <Text size="sm" fw={600} mb={4} title={labelTitle(side.label)}>
                    {side.label}
                  </Text>
                  <Lines group={side.side} lines={side.lines} />
                </Box>
              ))}
            </SimpleGrid>
          </Block>
          <Block title="Results">
            <Stack gap={6}>
              <Text size="sm" fw={600}>
                Mismatches (FALSE) per compare column
              </Text>
              <Lines group="mismatches" lines={model.mismatches} emphasise />
              <Divider my={4} />
              <Line group="results" line={{ label: 'Keys where All Match is FALSE', value: model.allMatchFalse }} emphasise />
              <Divider my={4} />
              <Text size="sm" fw={600}>
                Data issues by type
              </Text>
              {model.dataIssues.length > 0 ? (
                <Lines group="data-issues" lines={model.dataIssues} emphasise />
              ) : (
                <Text size="sm" c="dimmed" data-testid="summary-no-data-issues">
                  No data issues
                </Text>
              )}
            </Stack>
          </Block>
        </SimpleGrid>

        <Alert variant="light" color="gray" icon={<IconEyeOff size={18} />} data-testid="summary-hidden-note" py="xs" title={labelTitle(model.hiddenRowsNote)}>
          {model.hiddenRowsNote}
        </Alert>

        <Block title="Run settings">
          <Stack gap="md" data-testid="summary-settings">
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
              {[...model.settings.files, ...model.settings.sides, ...model.settings.shared].map((line) => (
                <Line key={line.label} group="settings" line={line} stacked />
              ))}
              <Line group="settings" line={{ label: 'Run at', value: model.settings.ranAt }} stacked />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
              <Pairs title="Key Pairs" testId="summary-key-pairs" pairs={model.settings.keyPairs} labels={labels} withFunction={false} />
              <Pairs
                title="Compare Pairs"
                testId="summary-compare-pairs"
                pairs={model.settings.comparePairs}
                labels={labels}
                withFunction={model.settings.comparePairs.some((pair) => pair.function !== null)}
              />
            </SimpleGrid>
            {model.settings.filters.length > 0 && <RowFilters filters={model.settings.filters} labels={labels} />}
          </Stack>
        </Block>
      </Stack>
    </Paper>
  );
}

/** Each key count with the sub-lines that follow it (F31): they are shown indented under their tile. */
function keyTiles(lines: SummaryLine[]): { line: SummaryLine; subs: SummaryLine[] }[] {
  const tiles: { line: SummaryLine; subs: SummaryLine[] }[] = [];
  for (const line of lines) {
    if (line.sub && tiles.length > 0) tiles[tiles.length - 1]!.subs.push(line);
    else tiles.push({ line, subs: [] });
  }
  return tiles;
}

function SubLine({ group, line }: { group: string; line: SummaryLine }) {
  const labelTitle = useLabelTitle();
  return (
    <Group
      justify="space-between"
      gap="sm"
      wrap="nowrap"
      align="flex-start"
      ml="sm"
      mt={4}
      pl="xs"
      style={{ borderLeft: '2px solid var(--mantine-color-gray-4)' }}
      data-testid="summary-line"
      data-group={group}
      data-label={line.label}
      data-sub="true"
    >
      <Text size="xs" c="dimmed" title={labelTitle(line.label)}>
        {line.label}
      </Text>
      <Text size="xs" fw={600} data-testid="summary-value">
        {line.value}
      </Text>
    </Group>
  );
}

/** The row filters of the run (F31), by side: the side's role word with its label, then one line per filter. */
function RowFilters({ filters, labels }: { filters: SummaryModel['settings']['filters']; labels: SideLabels }) {
  return (
    <Box data-testid="summary-filters">
      <Text size="sm" fw={600} mb={4}>
        Row filters
      </Text>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        {(['Comparison', 'Reference'] as const).map((side) => {
          const own = filters.filter((filter) => filter.side === side);
          if (own.length === 0) return null;
          return (
            <Table key={side} withTableBorder verticalSpacing={4} fz="sm" data-testid="summary-filter-table" data-side={side}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={36}>#</Table.Th>
                  <Table.Th>
                    <RoleWithTag side={side === 'Comparison' ? 'comparison' : 'reference'} label={side === 'Comparison' ? labels.comparison : labels.reference}>
                      {side}
                    </RoleWithTag>
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {own.map((filter) => (
                  <Table.Tr key={filter.number} data-testid="summary-filter">
                    <Table.Td c="dimmed">{filter.number}</Table.Td>
                    <Table.Td style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{filter.text}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          );
        })}
      </SimpleGrid>
    </Box>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box>
      <Text size="xs" tt="uppercase" fw={600} c="dimmed" mb="xs" style={{ letterSpacing: '0.04em' }}>
        {title}
      </Text>
      {children}
    </Box>
  );
}

function Tile({ group, line }: { group: string; line: SummaryLine }) {
  const labelTitle = useLabelTitle();
  return (
    <Paper withBorder radius="md" p="sm" bg="var(--mantine-color-gray-0)" data-testid="summary-line" data-group={group} data-label={line.label}>
      <Text size="xs" c="dimmed" title={labelTitle(line.label)}>
        {line.label}
      </Text>
      <Text fw={650} fz="xl" data-testid="summary-value">
        {line.value}
      </Text>
    </Paper>
  );
}

function Lines({ group, lines, emphasise }: { group: string; lines: SummaryLine[]; emphasise?: boolean }) {
  return (
    <Stack gap={4}>
      {lines.map((line) => (
        <Line key={line.label} group={group} line={line} emphasise={emphasise} />
      ))}
    </Stack>
  );
}

function Line({ group, line, emphasise, stacked }: { group: string; line: SummaryLine; emphasise?: boolean; stacked?: boolean }) {
  const highlighted = emphasise && line.value !== '0';
  if (stacked) {
    return (
      <Box data-testid="summary-line" data-group={group} data-label={line.label}>
        <Text size="xs" c="dimmed">
          {line.label}
        </Text>
        <Text size="sm" fw={500} data-testid="summary-value" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {line.value}
        </Text>
      </Box>
    );
  }
  return (
    <Group justify="space-between" gap="sm" wrap="nowrap" data-testid="summary-line" data-group={group} data-label={line.label}>
      <Text size="sm">{line.label}</Text>
      <Text size="sm" fw={600} c={highlighted ? 'red.8' : undefined} data-testid="summary-value">
        {line.value}
      </Text>
    </Group>
  );
}

function Pairs({ title, testId, pairs, labels, withFunction }: { title: string; testId: string; pairs: PairLine[]; labels: SideLabels; withFunction: boolean }) {
  return (
    <Box>
      <Text size="sm" fw={600} mb={4}>
        {title}
      </Text>
      <Table withTableBorder verticalSpacing={4} fz="sm" data-testid={testId}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th w={36}>#</Table.Th>
            <Table.Th>
              <RoleWithTag side="comparison" label={labels.comparison}>
                Comparison header
              </RoleWithTag>
            </Table.Th>
            <Table.Th>
              <RoleWithTag side="reference" label={labels.reference}>
                Reference header
              </RoleWithTag>
            </Table.Th>
            {withFunction && <Table.Th>Aggregation function</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {pairs.map((pair, i) => (
            <Table.Tr key={i} data-testid="summary-pair">
              <Table.Td c="dimmed">{i + 1}</Table.Td>
              <Table.Td style={{ whiteSpace: 'pre' }}>{pair.comparison}</Table.Td>
              <Table.Td style={{ whiteSpace: 'pre' }}>{pair.reference}</Table.Td>
              {withFunction && <Table.Td>{pair.function ?? ''}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}
