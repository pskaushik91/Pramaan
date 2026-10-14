import { Code, Group, Stack, Text } from '@mantine/core';
import { useMemo } from 'react';
import { useKeyCheck, useSideLabels } from '../hooks';
import { useLabelTitle } from '../labelTitle';
import { labelOf } from '../state/labels';
import { exampleKeys } from '../state/messages';
import { useAppStore } from '../store';

/**
 * An example of the composite key (decision F19), under the Key Pairs table: the displayed key of each side's first
 * row, and the Key Pairs that make up its parts, in order. It updates as Key Pairs are added, removed or reordered.
 */
export function ExampleKey() {
  const check = useKeyCheck();
  const keyPairs = useAppStore((state) => state.setup.keyPairs);
  const examples = useMemo(() => (check ? exampleKeys(check) : []), [check]);
  const labels = useSideLabels();
  const labelTitle = useLabelTitle();
  if (!check || !labels || examples.length === 0) return null;
  const parts = check.usedKeyPairs.map((i) => keyPairs[i]?.comparison ?? '').filter((part) => part !== '');
  return (
    <Stack gap={6} data-testid="example-key" px={2}>
      <Group gap="xs" wrap="wrap">
        <Text size="sm" fw={600}>
          Example key
        </Text>
        <Text size="sm" c="dimmed">
          {parts.length === 1 ? `One part: ${parts[0]}` : `${parts.length} parts, joined with |: ${parts.join(' | ')}`}
        </Text>
      </Group>
      {examples.map((example) => (
        <Group key={example.side} gap="sm" wrap="nowrap" data-testid="example-key-line" data-side={example.side}>
          <Code fz="sm" style={{ whiteSpace: 'pre' }} data-testid="example-key-value">
            {example.key}
          </Code>
          <Text size="xs" c="dimmed" title={labelTitle(labelOf(example.side, labels))}>
            {labelOf(example.side, labels)} row {example.row}
          </Text>
        </Group>
      ))}
    </Stack>
  );
}
