import { Group, Text } from '@mantine/core';
import type { Setup } from '../../../engine';
import { legendItems } from '../../state/labels';

/**
 * The legend above the results (SPEC §9.1, decision F26): the file and sheet behind each role, in full. The rest of
 * the results name each side by its label, so this is where a user sees which file played which role, also after a
 * Swap. It wraps rather than being shortened.
 */
export function SideLegend({ setup }: { setup: Setup }) {
  return (
    <Group gap="lg" wrap="wrap" data-testid="side-legend">
      {legendItems(setup).map((item) => (
        <Text key={item.role} size="sm" c="dimmed" style={{ overflowWrap: 'anywhere' }} data-testid="side-legend-item">
          <Text span size="sm" fw={600} c="var(--mantine-color-text)">
            {item.role}:
          </Text>{' '}
          {item.text}
        </Text>
      ))}
    </Group>
  );
}
