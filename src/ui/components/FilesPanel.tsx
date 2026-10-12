import { ActionIcon, Alert, Box, Paper, ScrollArea, Select, SimpleGrid, Stack, Table, Text, Tooltip } from '@mantine/core';
import { IconAlertTriangle, IconArrowsLeftRight, IconInfoCircle } from '@tabler/icons-react';
import { useMemo } from 'react';
import { UNREADABLE_MESSAGE, displayText, fileFormat, type Value } from '../../engine';
import { useSelectedSheet } from '../hooks';
import { mergedCellsNote } from '../state/messages';
import { SIDE_LABEL, sameFileAndSheet, type SideKey } from '../state/setup';
import { useAppStore } from '../store';
import { Section } from './Section';

/** Select files and sheets (SPEC §4.2), with Swap (SPEC §2). */
export function FilesPanel() {
  const swap = useAppStore((state) => state.swap);
  const sameSheet = useAppStore((state) => sameFileAndSheet(state.setup));
  return (
    <Section
      step={2}
      title="Select files and sheets"
      testId="files-panel"
      description="Row 1 of each sheet holds the column headers. Columns are matched by header name."
      actions={
        <Tooltip label="Swap Comparison and Reference">
          <ActionIcon variant="light" size="lg" onClick={swap} aria-label="Swap">
            <IconArrowsLeftRight size={18} />
          </ActionIcon>
        </Tooltip>
      }
    >
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
        <SidePicker side="comparison" />
        <SidePicker side="reference" />
      </SimpleGrid>
      {sameSheet && (
        <Alert color="orange" variant="light" icon={<IconAlertTriangle size={18} />} data-testid="same-sheet-warning">
          The same file and sheet are selected on both sides. The run is allowed, but every key compares with itself.
        </Alert>
      )}
    </Section>
  );
}

function SidePicker({ side }: { side: SideKey }) {
  const label = SIDE_LABEL[side];
  const listing = useAppStore((state) => state.listing);
  const { file, sheet } = useAppStore((state) => state.setup[side]);
  const selectFile = useAppStore((state) => state.selectFile);
  const selectSheet = useAppStore((state) => state.selectSheet);
  const entry = useSelectedSheet(side);

  const fileOptions = useMemo(
    () =>
      (listing?.files ?? []).map((listed) =>
        listed.readable ? { value: listed.name, label: listed.name } : { value: listed.name, label: `${listed.name} (${UNREADABLE_MESSAGE})`, disabled: true },
      ),
    [listing],
  );
  const sheetNames = listing?.files.find((listed) => listed.name === file)?.sheetNames ?? [];
  const sheetError = entry?.status === 'ready' ? entry.headerMessage : entry?.status === 'unreadable' ? `${file} can't be read.` : null;
  const mergedNote = entry?.status === 'ready' ? mergedCellsNote(entry.sheet) : null;

  return (
    <Paper withBorder p="md" radius="md" bg="var(--mantine-color-gray-0)" data-testid={`side-${side}`}>
      <Stack gap="sm">
        <Text fw={600} size="sm" c="indigo.7" tt="uppercase" lts={0.5}>
          {label}
        </Text>
        <Select
          label={`${label} file`}
          placeholder={listing ? 'Choose a file' : 'Choose a folder first'}
          data={fileOptions}
          value={file}
          onChange={(value) => selectFile(side, value)}
          disabled={!listing}
          allowDeselect={false}
          maxDropdownHeight={320}
          comboboxProps={{ withinPortal: true }}
        />
        <Select
          label={`${label} sheet`}
          placeholder={file ? 'Choose a sheet' : 'Choose a file first'}
          data={sheetNames}
          value={sheet}
          onChange={(value) => selectSheet(side, value)}
          disabled={!file}
          allowDeselect={false}
          error={sheetError}
        />
        {mergedNote && (
          <Alert color="indigo" variant="light" icon={<IconInfoCircle size={18} />} p="xs" data-testid={`merged-note-${side}`}>
            <Text size="xs">{mergedNote}</Text>
          </Alert>
        )}
        {file && fileFormat(file) === 'csv' && entry?.status === 'ready' && <CsvPreview side={side} rows={entry.sheet.rows.slice(0, 5)} />}
      </Stack>
    </Paper>
  );
}

/** The first 5 rows of a selected CSV file, as raw text, so the user can confirm it was read correctly (SPEC §3). */
function CsvPreview({ side, rows }: { side: SideKey; rows: Value[][] }) {
  return (
    <Box data-testid={`csv-preview-${side}`}>
      <Text size="xs" c="dimmed" mb={4}>
        Preview: first {rows.length} rows of the file, as read
      </Text>
      <ScrollArea type="auto">
        <Table withTableBorder withColumnBorders fz="xs" verticalSpacing={4} horizontalSpacing="xs" bg="white">
          <Table.Tbody>
            {rows.map((row, r) => (
              <Table.Tr key={r} data-testid="csv-preview-row">
                {row.map((value, c) => (
                  <Table.Td key={c} style={{ whiteSpace: 'pre' }} fw={r === 0 ? 600 : undefined}>
                    {displayText(value)}
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </ScrollArea>
    </Box>
  );
}
