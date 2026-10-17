import { Group, SegmentedControl, Select, SimpleGrid, Stack, Switch, Text, TextInput } from '@mantine/core';
import { IconStack2 } from '@tabler/icons-react';
import { useKeyCheck, useSideLabels } from '../hooks';
import { useLabelTitle } from '../labelTitle';
import { aggregationLine } from '../state/messages';
import type { Aggregation, DuplicateHandling } from '../../engine';
import { SIDE_KEYS, SIDE_LABEL, duplicateHandlingDisabled } from '../state/setup';
import { useAppStore } from '../store';
import { Section } from './Section';
import { RoleWithTag } from './SideTag';

/** Aggregation, one setting per side (SPEC §4.4). */
export function AggregationPanel() {
  const setAggregation = useAppStore((state) => state.setAggregation);
  const comparison = useAppStore((state) => state.setup.comparison.aggregation);
  const reference = useAppStore((state) => state.setup.reference.aggregation);
  const values = { comparison, reference };
  const check = useKeyCheck();
  const labels = useSideLabels();
  return (
    <Section
      step={5}
      title="Aggregation"
      testId="aggregation-panel"
      description="Aggregate by key groups a side's rows by the composite key before comparing."
    >
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        {SIDE_KEYS.map((side) => (
          <Stack gap={6} key={side}>
            <Text size="sm" fw={500}>
              <RoleWithTag side={side} label={labels?.[side]} id={`aggregation-${side}`}>
                {SIDE_LABEL[side]}
              </RoleWithTag>
            </Text>
            <SegmentedControl
              aria-labelledby={`aggregation-${side}`}
              data-testid={`aggregation-${side}`}
              data={['None', 'Aggregate by key']}
              value={values[side]}
              onChange={(value) => setAggregation(side, value as Aggregation)}
              fullWidth
            />
            <AggregationGroups line={values[side] === 'Aggregate by key' ? aggregationLine(check, SIDE_LABEL[side], labels) : null} side={side} />
          </Stack>
        ))}
      </SimpleGrid>
    </Section>
  );
}

/** The group count of an aggregated side, shown under its toggle (decision F20), as the live key check words it. */
function AggregationGroups({ line, side }: { line: string | null; side: string }) {
  const labelTitle = useLabelTitle();
  if (!line) return null;
  return (
    <Group gap={8} wrap="nowrap" data-testid={`aggregation-groups-${side}`}>
      <IconStack2 size={16} color="var(--mantine-color-indigo-6)" aria-hidden />
      <Text size="sm" title={labelTitle(line)}>
        {line}
      </Text>
    </Group>
  );
}

/** Settings (SPEC §4.6): Threshold, Ignore sign and duplicate handling per side. */
export function SettingsPanel() {
  const setup = useAppStore((state) => state.setup);
  const setThreshold = useAppStore((state) => state.setThreshold);
  const setIgnoreSign = useAppStore((state) => state.setIgnoreSign);
  const setDuplicateHandling = useAppStore((state) => state.setDuplicateHandling);
  const labels = useSideLabels();
  return (
    <Section step={7} title="Settings" testId="settings-panel">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg" verticalSpacing="lg">
        <TextInput
          label="Threshold"
          description={
            'The maximum difference between two numbers that still gives a match. Use 0 for an exact match. Threshold applies ' +
            'only when both values are numbers, including numbers in text format, such as "1,000". It does not apply to dates, ' +
            'text, alphanumeric codes, TRUE/FALSE values, blanks or Excel errors.'
          }
          value={setup.threshold}
          onChange={(event) => setThreshold(event.currentTarget.value)}
          inputMode="decimal"
          styles={{ wrapper: { width: 260 } }}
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
            label={
              <RoleWithTag side={side} label={labels?.[side]}>
                Duplicate handling: {SIDE_LABEL[side]}
              </RoleWithTag>
            }
            aria-label={`Duplicate handling: ${SIDE_LABEL[side]}`}
            description={duplicateHandlingDisabled(setup, side) ? 'Not used while this side is aggregated.' : 'How duplicate keys on this side are treated.'}
            data={['Exclude', 'First occurrence', 'Last occurrence']}
            value={setup[side].duplicateHandling}
            onChange={(value) => value && setDuplicateHandling(side, value as DuplicateHandling)}
            disabled={duplicateHandlingDisabled(setup, side)}
            allowDeselect={false}
            styles={{ wrapper: { width: 260 } }}
          />
        ))}
      </SimpleGrid>
    </Section>
  );
}
