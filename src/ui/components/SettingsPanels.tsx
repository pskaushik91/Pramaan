import { Group, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, TextInput } from '@mantine/core';
import type { Aggregation, DuplicateHandling } from '../../engine';
import { SIDE_KEYS, SIDE_LABEL, duplicateHandlingDisabled } from '../state/setup';
import { useAppStore } from '../store';
import { Section } from './Section';

/** Aggregation, one setting per side (SPEC §4.4). */
export function AggregationPanel() {
  const setAggregation = useAppStore((state) => state.setAggregation);
  const comparison = useAppStore((state) => state.setup.comparison.aggregation);
  const reference = useAppStore((state) => state.setup.reference.aggregation);
  const values = { comparison, reference };
  return (
    <Section
      step={4}
      title="Aggregation"
      testId="aggregation-panel"
      description="Aggregate by key groups a side's rows by the composite key before comparing."
    >
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        {SIDE_KEYS.map((side) => (
          <Stack gap={6} key={side}>
            <Text size="sm" fw={500} id={`aggregation-${side}`}>
              {SIDE_LABEL[side]}
            </Text>
            <SegmentedControl
              aria-labelledby={`aggregation-${side}`}
              data-testid={`aggregation-${side}`}
              data={['None', 'Aggregate by key']}
              value={values[side]}
              onChange={(value) => setAggregation(side, value as Aggregation)}
              fullWidth
            />
          </Stack>
        ))}
      </SimpleGrid>
    </Section>
  );
}

/** Settings (SPEC §4.6): Threshold, Ignore sign and duplicate handling per side. */
export function SettingsPanel() {
  const setup = useAppStore((state) => state.setup);
  const setThreshold = useAppStore((state) => state.setThreshold);
  const setIgnoreSign = useAppStore((state) => state.setIgnoreSign);
  const setDuplicateHandling = useAppStore((state) => state.setDuplicateHandling);
  return (
    <Section step={6} title="Settings" testId="settings-panel">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" verticalSpacing="lg">
        <TextInput
          label="Threshold"
          description="Numeric tolerance; 0 means the numbers must be equal. Not applied to dates."
          value={setup.threshold}
          onChange={(event) => setThreshold(event.currentTarget.value)}
          inputMode="decimal"
          w={260}
        />
        <Group align="flex-end" pb={4}>
          <Switch
            label="Ignore sign"
            description="Compare numbers on their absolute values, so −500 matches +500."
            checked={setup.ignoreSign}
            onChange={(event) => setIgnoreSign(event.currentTarget.checked)}
          />
        </Group>
        {SIDE_KEYS.map((side) => (
          <Select
            key={side}
            label={`Duplicate handling: ${SIDE_LABEL[side]}`}
            description={duplicateHandlingDisabled(setup, side) ? 'Not used while this side is aggregated.' : 'How duplicate keys on this side are treated.'}
            data={['Exclude', 'First occurrence', 'Last occurrence']}
            value={setup[side].duplicateHandling}
            onChange={(value) => value && setDuplicateHandling(side, value as DuplicateHandling)}
            disabled={duplicateHandlingDisabled(setup, side)}
            allowDeselect={false}
            w={260}
          />
        ))}
      </SimpleGrid>
    </Section>
  );
}
