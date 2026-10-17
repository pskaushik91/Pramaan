import { Badge, Box, Grid, Group, Modal, NavLink, ScrollArea, Stack, Table, Text } from '@mantine/core';
import { useMemo, useState } from 'react';
import { displayText, duplicateReview, type DuplicateReview as Review } from '../../engine';
import { useCheckSides, useSetupNames, useSideLabels } from '../hooks';
import { LabelTitleProvider, useLabelTitle } from '../labelTitle';
import { labelOf, screenLabels, type SideLabels } from '../state/labels';
import { parseThreshold, toEngineSetup } from '../state/setup';
import { useAppStore } from '../store';

/**
 * The Duplicate Review screen (SPEC §6.7). Read-only: it explains why a key repeats. Left, the duplicate keys with
 * their row counts; right, every row of the selected key from both files, stacked, with the columns that stay the
 * same collapsed into one line and the columns that differ shown in full and highlighted.
 *
 * Opened from the live key check, it reviews the setup on screen with the sheets read at selection. Opened from the
 * results' Duplicates section, it reviews the run: its Setup and the sheets it read.
 */
export function DuplicateReview() {
  const review = useAppStore((state) => state.review);
  const close = useAppStore((state) => state.closeReview);
  const setup = useAppStore((state) => state.setup);
  const run = useAppStore((state) => state.results);
  const sides = useCheckSides();
  const setupLabels = useSideLabels();
  const setupNames = useSetupNames();
  const model = useMemo(() => {
    if (!review) return null;
    if (review.source === 'results') {
      if (!run) return null;
      const { setup: runSetup, sheets } = run;
      return duplicateReview({
        comparison: {
          sheet: sheets.comparison,
          aggregation: runSetup.comparison.aggregation,
          duplicateHandling: runSetup.comparison.duplicateHandling,
          filters: runSetup.comparison.filters,
        },
        reference: {
          sheet: sheets.reference,
          aggregation: runSetup.reference.aggregation,
          duplicateHandling: runSetup.reference.duplicateHandling,
          filters: runSetup.reference.filters,
        },
        keyPairs: runSetup.keyPairs,
        comparePairs: runSetup.comparePairs,
        settings: { threshold: runSetup.threshold, ignoreSign: runSetup.ignoreSign },
      });
    }
    if (!sides) return null;
    const engine = toEngineSetup(setup);
    const threshold = parseThreshold(setup.threshold);
    return duplicateReview({
      ...sides,
      keyPairs: engine.keyPairs,
      comparePairs: engine.comparePairs,
      // An invalid Threshold field (Run reports it) is read as 0 here.
      settings: { threshold: Number.isNaN(threshold) || threshold < 0 ? 0 : threshold, ignoreSign: setup.ignoreSign },
    });
  }, [review, sides, setup, run]);

  const initial = (keys: Review['keys']): number => {
    if (!review) return 0;
    const index =
      review.source === 'results'
        ? keys.findIndex((key) => key.compositeKey === review.compositeKey)
        : keys.findIndex((key) => key.repeatsOn.includes(review.side));
    return Math.max(0, index);
  };

  // Opened from the results, the run's files name the sides; from the setup screen, the files chosen there (F26).
  const labels = review?.source === 'results' ? (run ? screenLabels(run.results.setup) : null) : setupLabels;

  return (
    <Modal opened={review !== null} onClose={close} title="Duplicate Review" size="95%" centered>
      {model && review && labels ? (
        <LabelTitleProvider names={review.source === 'results' ? (run?.results.setup ?? null) : setupNames}>
          <ReviewBody
            key={review.source === 'results' ? `run:${review.compositeKey}` : `setup:${review.side}`}
            model={model}
            labels={labels}
            initial={initial(model.keys)}
          />
        </LabelTitleProvider>
      ) : (
        <Text size="sm" c="dimmed">
          No duplicate keys to review.
        </Text>
      )}
    </Modal>
  );
}

function ReviewBody({ model, labels, initial }: { model: Review; labels: SideLabels; initial: number }) {
  const [selected, setSelected] = useState(initial);
  const labelTitle = useLabelTitle();
  const key = model.keys[selected];

  if (!key) {
    return (
      <Text size="sm" c="dimmed">
        No duplicate keys to review.
      </Text>
    );
  }
  const same = model.columns.filter((_, c) => key.same[c]);
  const differing = model.columns.map((column, c) => ({ column, c })).filter(({ c }) => !key.same[c]);

  return (
    <Grid gap="lg" data-testid="duplicate-review">
      <Grid.Col span={{ base: 12, md: 3 }}>
        <Text size="xs" c="dimmed" tt="uppercase" fw={600} mb="xs">
          Duplicate keys
        </Text>
        <ScrollArea.Autosize mah="70vh">
          <Stack gap={2} data-testid="review-keys">
            {model.keys.map((entry, index) => (
              <NavLink
                key={entry.compositeKey}
                active={index === selected}
                onClick={() => setSelected(index)}
                label={`${entry.displayedKey} — ${labels.comparison}: ${entry.counts.comparison}, ${labels.reference}: ${entry.counts.reference}`}
                title={labelTitle(`${labels.comparison}: ${entry.counts.comparison}, ${labels.reference}: ${entry.counts.reference}`)}
                data-testid="review-key"
                variant="light"
              />
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Grid.Col>
      <Grid.Col span={{ base: 12, md: 9 }}>
        <Stack gap="md">
          <Group gap="xs">
            <Text fw={600}>{key.displayedKey}</Text>
            {key.repeatsOn.map((side) => (
              <Badge key={side} variant="light" color="orange" tt="none" title={labelTitle(labelOf(side, labels))}>
                Repeats in {labelOf(side, labels)}
              </Badge>
            ))}
          </Group>
          {same.length > 0 && (
            <Text size="sm" data-testid="review-same">
              Same in every row: {same.map((column) => column.label).join(', ')}
            </Text>
          )}
          <ScrollArea type="auto">
            <Table withTableBorder withColumnBorders verticalSpacing="xs" data-testid="review-rows" miw={400}>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Row</Table.Th>
                  {differing.map(({ column, c }) => (
                    <Table.Th key={c} bg="yellow.1" data-testid="review-differing-column">
                      {column.label}
                    </Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {key.rows.map((row) => (
                  <Table.Tr key={`${row.side}-${row.row}`} data-testid="review-row">
                    <Table.Td>
                      <Text size="sm" fw={500} style={{ whiteSpace: 'nowrap' }} title={labelTitle(labelOf(row.side, labels))}>
                        {labelOf(row.side, labels)} row {row.row}
                      </Text>
                    </Table.Td>
                    {differing.map(({ c }) => (
                      <Table.Td key={c} bg="yellow.0" style={{ whiteSpace: 'pre' }}>
                        {row.values[c] ? displayText(row.values[c]!) : ''}
                      </Table.Td>
                    ))}
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </ScrollArea>
          {differing.length === 0 && (
            <Box>
              <Text size="sm" c="dimmed">
                Every column is the same in every row.
              </Text>
            </Box>
          )}
        </Stack>
      </Grid.Col>
    </Grid>
  );
}
