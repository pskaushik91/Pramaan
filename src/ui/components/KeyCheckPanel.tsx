import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconCircleCheck, IconStack2 } from '@tabler/icons-react';
import { useMemo } from 'react';
import { useKeyCheck, useSideLabels } from '../hooks';
import { useLabelTitle } from '../labelTitle';
import { keyCheckLines, type KeyCheckLine } from '../state/messages';
import { useAppStore } from '../store';

/** The live key check (SPEC §6.4), directly under the Key Pairs table. It never blocks the run. */
export function KeyCheckPanel() {
  const check = useKeyCheck();
  const labels = useSideLabels();
  const labelTitle = useLabelTitle();
  const lines = useMemo(() => (check && labels ? keyCheckLines(check, labels) : []), [check, labels]);
  const openReview = useAppStore((state) => state.openReview);
  const setAggregation = useAppStore((state) => state.setAggregation);

  return (
    <Paper withBorder radius="md" p="sm" bg="var(--mantine-color-gray-0)" data-testid="key-check" aria-live="polite" aria-label="Live key check">
      {!check ? (
        <Text size="sm" c="dimmed">
          The key check appears once both sheets and a complete Key Pair are chosen.
        </Text>
      ) : (
        <Stack gap={6}>
          {lines.map((line) => (
            <Group key={line.text} gap="sm" justify="space-between" wrap="nowrap" data-testid="key-check-line" data-kind={line.kind}>
              <Group gap={8} wrap="nowrap">
                <LineIcon line={line} />
                <Text size="sm" c={line.kind === 'duplicates' || line.kind === 'stranded' || line.kind === 'long-numeric-id' ? 'orange.9' : undefined} data-testid="key-check-text" title={labelTitle(line.text)}>
                  {line.text}
                </Text>
              </Group>
              {line.kind === 'duplicates' && (
                <Group gap={6} wrap="nowrap">
                  <Button size="compact-sm" variant="light" onClick={() => openReview(line.side)}>
                    Review
                  </Button>
                  <Button
                    size="compact-sm"
                    variant="default"
                    onClick={() => setAggregation(line.side === 'Comparison' ? 'comparison' : 'reference', 'Aggregate by key')}
                  >
                    Aggregate this side
                  </Button>
                </Group>
              )}
            </Group>
          ))}
        </Stack>
      )}
    </Paper>
  );
}

function LineIcon({ line }: { line: KeyCheckLine }) {
  if (line.kind === 'groups') return <IconStack2 size={16} color="var(--mantine-color-indigo-6)" aria-hidden />;
  if (line.kind === 'unique' || line.kind === 'side-unique') return <IconCircleCheck size={16} color="var(--mantine-color-teal-7)" aria-hidden />;
  return <IconAlertTriangle size={16} color="var(--mantine-color-orange-7)" aria-hidden />;
}
