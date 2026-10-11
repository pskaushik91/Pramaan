import { Badge, Box, Grid, Group, Modal, NavLink, ScrollArea, Stack, Table, Text } from '@mantine/core';
import { useMemo, useState } from 'react';
import { displayText, duplicateReview, type DuplicateReview as Review } from '../../engine';
import { useCheckSides } from '../hooks';
import { parseThreshold, toEngineSetup } from '../state/setup';
import { useAppStore } from '../store';

/**
 * The Duplicate Review screen (SPEC §6.7). Read-only: it explains why a key repeats. Left, the duplicate keys with
 * their row counts; right, every row of the selected key from both files, stacked, with the columns that stay the
 * same collapsed into one line and the columns that differ shown in full and highlighted.
 */
export function DuplicateReview() {
  const review = useAppStore((state) => state.review);
  const close = useAppStore((state) => state.closeReview);
  const setup = useAppStore((state) => state.setup);
  const sides = useCheckSides();
  const model = useMemo(() => {
    if (!review || !sides) return null;
    const engine = toEngineSetup(setup);
    const threshold = parseThreshold(setup.threshold);
    return duplicateReview({
      ...sides,
      keyPairs: engine.keyPairs,
      comparePairs: engine.comparePairs,
      // An invalid Threshold field (Run reports it) is read as 0 here.
      settings: { threshold: Number.isNaN(threshold) || threshold < 0 ? 0 : threshold, ignoreSign: setup.ignoreSign },
    });
  }, [review, sides, setup]);

  return (
    <Modal opened={review !== null} onClose={close} title="Duplicate Review" size="95%" centered>
      {model && review ? (
        <ReviewBody key={review.side} model={model} focus={review.side} />
      ) : (
        <Text size="sm" c="dimmed">
          No duplicate keys to review.
        </Text>
      )}
    </Modal>
  );
}

function ReviewBody({ model, focus }: { model: Review; focus: 'Comparison' | 'Reference' }) {
  const initial = Math.max(0, model.keys.findIndex((key) => key.repeatsOn.includes(focus)));
  const [selected, setSelected] = useState(initial);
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
                label={`${entry.displayedKey} — Comparison: ${entry.counts.comparison}, Reference: ${entry.counts.reference}`}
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
              <Badge key={side} variant="light" color="orange" tt="none">
                Repeats in {side}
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
                      <Text size="sm" fw={500} style={{ whiteSpace: 'nowrap' }}>
                        {row.side} row {row.row}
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
