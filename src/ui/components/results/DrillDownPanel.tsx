import { Badge, Drawer, Group, ScrollArea, Stack, Table, Text } from '@mantine/core';
import { useLabelTitle } from '../../labelTitle';
import type { DrillDown, DrillDownSide } from '../../state/results';
import { valueText } from '../../state/results';

/**
 * The drill-down (SPEC §9.2): for one grid row, the source rows that make up each value, per side, with their source
 * row numbers and original values. An aggregated side ends with the aggregated results; a side that is not
 * aggregated shows its single source row.
 */
export function DrillDownPanel({ drill, onClose }: { drill: DrillDown | null; onClose: () => void }) {
  return (
    <Drawer
      opened={drill !== null}
      onClose={onClose}
      position="right"
      size="xl"
      title={drill ? <Text fw={650} fz="lg" style={{ whiteSpace: 'pre' }}>Source rows for {drill.key}</Text> : null}
    >
      {drill && (
        <Stack gap="xl" data-testid="drill-down" data-key={drill.key}>
          {drill.sides.map((side) => (
            <SideRows key={side.side} side={side} />
          ))}
        </Stack>
      )}
    </Drawer>
  );
}

function SideRows({ side }: { side: DrillDownSide }) {
  const labelTitle = useLabelTitle();
  return (
    <Stack gap="xs" data-testid="drill-down-side" data-side={side.side}>
      <Group gap="xs">
        <Text fw={600} title={labelTitle(side.label)}>
          {side.label}
        </Text>
        <Badge variant="light" color={side.aggregated ? 'indigo' : 'gray'} tt="none">
          {side.aggregated ? 'Aggregate by key' : 'Not aggregated'}
        </Badge>
        <Text size="sm" c="dimmed">
          {side.rows.length === 1 ? '1 source row' : `${side.rows.length} source rows`}
        </Text>
      </Group>
      {side.rows.length === 0 ? (
        <Text size="sm" c="dimmed" data-testid="drill-down-empty" title={side.emptyText ? labelTitle(side.emptyText) : undefined}>
          {side.emptyText}
        </Text>
      ) : (
        <ScrollArea type="auto">
          <Table withTableBorder withColumnBorders verticalSpacing={6} fz="sm" miw={360}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Source Row</Table.Th>
                <Table.Th>Key</Table.Th>
                {side.columns.map((column, i) => (
                  <Table.Th key={i} data-testid="drill-down-column">
                    {column}
                  </Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {side.rows.map((row) => (
                <Table.Tr key={row.row} data-testid="drill-down-row" data-row={row.row}>
                  <Table.Td data-testid="drill-down-row-number">{row.row}</Table.Td>
                  <Table.Td style={{ whiteSpace: 'pre' }}>{row.key}</Table.Td>
                  {row.values.map((value, i) => (
                    <Table.Td key={i} style={{ whiteSpace: 'pre' }} data-testid="drill-down-value">
                      {valueText(value)}
                    </Table.Td>
                  ))}
                </Table.Tr>
              ))}
            </Table.Tbody>
            {side.aggregated && side.result && (
              <Table.Tfoot>
                <Table.Tr data-testid="drill-down-result" bg="var(--mantine-color-gray-0)">
                  <Table.Th colSpan={2}>Aggregated</Table.Th>
                  {side.result.map((value, i) => (
                    <Table.Th key={i}>
                      {side.functions[i] && (
                        <Text span size="xs" c="dimmed" fw={500} mr={6}>
                          {side.functions[i]}
                        </Text>
                      )}
                      <span style={{ whiteSpace: 'pre' }} data-testid="drill-down-result-value">
                        {valueText(value)}
                      </span>
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Tfoot>
            )}
          </Table>
        </ScrollArea>
      )}
    </Stack>
  );
}
