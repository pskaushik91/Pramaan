import { ActionIcon, Autocomplete, Badge, Box, Button, Group, Paper, Select, SimpleGrid, Stack, TagsInput, Text, TextInput, Tooltip } from '@mantine/core';
import type { ComboboxGenericItem, ComboboxItem, ComboboxLikeRenderOptionInput, OptionsFilter } from '@mantine/core';
import { IconCopy, IconPlus, IconTrash } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FILTER_CONDITIONS, conditionValues, type FilterCondition } from '../../engine';
import { useColumnSuggestions, useFilterCheck, useHeaderOptions, useSideLabels } from '../hooks';
import { useLabelTitle } from '../labelTitle';
import { filterEffectLines, filterTotalLine, formatCount } from '../state/messages';
import { SIDE_KEYS, SIDE_LABEL, copyTarget, listTags, parseListPaste, type FilterRow, type SideKey } from '../state/setup';
import { selectedSheet, useAppStore } from '../store';
import { Section } from './Section';
import { RoleWithTag } from './SideTag';

const OTHER_SIDE: Record<SideKey, SideKey> = { comparison: 'reference', reference: 'comparison' };

/**
 * The one-line hint under each condition in the Condition dropdown (design §4.2). The hints of Is null, Is null or
 * empty (§4.2) and Contains (§4.4) are the spec's words; the others follow the "A cell passes when …" column of §4.2.
 */
const CONDITION_HINT: Record<FilterCondition, string> = {
  'Equal to': 'the cell equals this value',
  'Not equal to': 'the cell does not equal this value',
  Contains: 'the value as shown in the file contains this text',
  'Does not contain': 'the value as shown in the file does not contain this text',
  'In list': 'the cell equals any value in the list',
  'Not in list': 'the cell equals no value in the list',
  'Is null': 'the cell is empty',
  'Is not null': 'the cell is not empty',
  'Is null or empty': 'the cell is empty, holds only spaces, or holds N/A, NULL or nil',
  'Is not null or empty': 'the cell holds a value other than spaces, N/A, NULL or nil',
};

/** Row filters (F31, SPEC §4.2a, design §8): each side's filters, side by side, with what each one does. */
export function FiltersPanel() {
  return (
    <Section
      step={3}
      title="Row filters"
      testId="filters-panel"
      description="Each side compares only the rows its filters keep. A filter can use any column of its sheet."
      actions={
        <Badge variant="light" color="gray" tt="none" fw={500} style={{ flexShrink: 0 }}>
          Optional
        </Badge>
      }
    >
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xl" verticalSpacing="xl">
        {SIDE_KEYS.map((side) => (
          <SideFilters key={side} side={side} />
        ))}
      </SimpleGrid>
    </Section>
  );
}

function SideFilters({ side }: { side: SideKey }) {
  const filters = useAppStore((state) => state.setup[side].filters);
  const addFilter = useAppStore((state) => state.addFilter);
  const check = useFilterCheck(side);
  const labels = useSideLabels();
  const labelTitle = useLabelTitle();
  const label = labels?.[side] ?? SIDE_LABEL[side];
  const lines = useMemo(() => (check ? filterEffectLines(check, filters) : null), [check, filters]);
  const total = check ? filterTotalLine(check, label) : null;
  // The filter Add filter has just added, whose Column takes the focus once it is shown (design §8.2).
  const [focusId, setFocusId] = useState<string | null>(null);

  const add = () => {
    addFilter(side);
    const added = useAppStore.getState().setup[side].filters;
    setFocusId(added[added.length - 1]?.id ?? null);
  };

  const empty = `No filters. Every row of ${label} is compared.`;
  return (
    <Stack gap="sm" role="group" aria-label={`${SIDE_LABEL[side]} row filters`} data-testid={`filters-${side}`}>
      <Group justify="space-between" align="center" gap="xs" wrap="wrap">
        <Text size="sm" fw={500} component="div">
          <RoleWithTag side={side} label={labels?.[side]}>
            {SIDE_LABEL[side]}
          </RoleWithTag>
        </Text>
        {total !== null && (
          <Text size="sm" c={total.startsWith('⚠') ? 'orange.9' : 'dimmed'} data-testid={`filters-total-${side}`} title={labelTitle(total)}>
            {total}
          </Text>
        )}
      </Group>
      {!check && (
        <Text size="sm" c="dimmed">
          Choose a sheet first.
        </Text>
      )}
      {check && filters.length === 0 && (
        <Text size="sm" c="dimmed" title={labelTitle(empty)}>
          {empty}
        </Text>
      )}
      {filters.map((filter, index) => (
        <FilterBlock
          key={filter.id}
          side={side}
          index={index}
          filter={filter}
          effect={lines?.[index] ?? null}
          focus={filter.id === focusId}
          onFocused={() => setFocusId(null)}
        />
      ))}
      {check && (
        <div>
          <Button variant="subtle" size="xs" leftSection={<IconPlus size={14} />} onClick={add} data-testid={`filter-add-${side}`}>
            Add filter
          </Button>
        </div>
      )}
    </Stack>
  );
}

/** One filter: line 1 Column, Condition, Copy and Remove; line 2 the Value control; line 3 the effect line. */
function FilterBlock({
  side,
  index,
  filter,
  effect,
  focus,
  onFocused,
}: {
  side: SideKey;
  index: number;
  filter: FilterRow;
  effect: string | null;
  focus: boolean;
  onFocused: () => void;
}) {
  const n = index + 1;
  const role = SIDE_LABEL[side];
  const name = `${role} filter ${n}`;
  const options = useHeaderOptions(side);
  const setFilterColumn = useAppStore((state) => state.setFilterColumn);
  const setFilterCondition = useAppStore((state) => state.setFilterCondition);
  const removeFilter = useAppStore((state) => state.removeFilter);
  const columnRef = useRef<HTMLInputElement>(null);
  const labelTitle = useLabelTitle();

  useEffect(() => {
    if (!focus) return;
    columnRef.current?.focus();
    onFocused();
  }, [focus, onFocused]);

  // A loaded column that row 1 can't confirm (its sheet fails the header row checks) is still shown.
  const columns = filter.column !== null && !options.includes(filter.column) ? [...options, filter.column] : options;
  const tone = effect === null ? undefined : effect.startsWith('⚠') ? 'orange.9' : effect.startsWith('✓') ? undefined : 'dimmed';

  return (
    <Paper withBorder radius="md" p="sm" bg="var(--mantine-color-gray-0)" data-testid={`filter-${side}-${n}`}>
      <Stack gap={8}>
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <Text size="sm" fw={600} c="dimmed" w={14} ta="right" pt={7} style={{ flexShrink: 0 }} aria-hidden>
            {n}
          </Text>
          <Group gap="xs" wrap="wrap" style={{ flex: 1, minWidth: 0 }}>
            <Select
              ref={columnRef}
              aria-label={`${name} column`}
              data={columns}
              value={filter.column}
              onChange={(column) => setFilterColumn(side, index, column)}
              placeholder={options.length > 0 ? 'Column' : 'Choose the sheet first'}
              searchable
              allowDeselect={false}
              nothingFoundMessage="No matching column"
              maxDropdownHeight={280}
              style={{ flex: '1 1 150px', minWidth: 0 }}
            />
            <Select
              aria-label={`${name} condition`}
              data={FILTER_CONDITIONS as unknown as string[]}
              value={filter.condition}
              onChange={(condition) => condition && setFilterCondition(side, index, condition as FilterCondition)}
              allowDeselect={false}
              renderOption={renderCondition}
              maxDropdownHeight={360}
              comboboxProps={{ width: 300, position: 'bottom-start' }}
              style={{ flex: '1 1 150px', minWidth: 0 }}
            />
          </Group>
          <Group gap={2} wrap="nowrap" pt={4} style={{ flexShrink: 0 }}>
            <CopyButton side={side} index={index} column={filter.column} />
            <Tooltip label={`Remove filter ${n}`}>
              <ActionIcon variant="subtle" color="red" aria-label={`Remove filter ${n}`} onClick={() => removeFilter(side, index)}>
                <IconTrash size={16} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>
        <Box pl={24}>
          <Stack gap={6}>
            <ValueControl side={side} index={index} filter={filter} label={`${name} value`} />
            {effect !== null && (
              <Text size="xs" c={tone} data-testid={`filter-effect-${side}-${n}`} title={labelTitle(effect)}>
                {effect}
              </Text>
            )}
          </Stack>
        </Box>
      </Stack>
    </Paper>
  );
}

/** A condition with its hint under it. The hint is left out of the option's name, so the option is named by its condition. */
function renderCondition({ option }: ComboboxLikeRenderOptionInput<ComboboxGenericItem>) {
  return (
    <div>
      <Text size="sm">{option.value}</Text>
      <Text size="xs" c="dimmed" aria-hidden>
        {CONDITION_HINT[option.value as FilterCondition]}
      </Text>
    </div>
  );
}

/**
 * Copy to the other side (design §8.2): enabled only when the other sheet has the filter's column exactly once (ruling
 * R11). Disabled, it stays hoverable, so its tooltip can say why.
 */
function CopyButton({ side, index, column }: { side: SideKey; index: number; column: string | null }) {
  const other = OTHER_SIDE[side];
  const otherHeaders = useAppStore((state) => {
    const entry = selectedSheet(state, other);
    return entry?.status === 'ready' && entry.headerMessage === null ? entry.headers : null;
  });
  const target = useAppStore((state) => copyTarget(state.setup, side, index, otherHeaders));
  const copyFilter = useAppStore((state) => state.copyFilter);
  const labels = useSideLabels();
  const otherRole = SIDE_LABEL[other];
  const otherLabel = labels?.[other] ?? otherRole;
  const label =
    target !== null
      ? `Copy to ${otherRole}`
      : column === null
        ? 'Choose a column first.'
        : otherHeaders === null
          ? `Choose the ${otherRole} sheet first.`
          : `${otherLabel} has no column named ${column}.`;
  const disabled = target === null;
  return (
    <Tooltip label={label} multiline maw={280}>
      <ActionIcon
        variant="subtle"
        color="gray"
        aria-label={label}
        aria-disabled={disabled || undefined}
        data-disabled={disabled || undefined}
        onClick={() => !disabled && copyFilter(side, index)}
      >
        <IconCopy size={16} />
      </ActionIcon>
    </Tooltip>
  );
}

/** The note under the value box of the four conditions that take several values separated by `;` (owner ruling F31d). */
export const SEMICOLON_NOTE = 'Separate several values with a semicolon (;).';

/** The text after the last semicolon: the value being typed in a box that holds several (owner ruling F31d). */
function lastPart(text: string): string {
  return text.slice(text.lastIndexOf(';') + 1);
}

/** Narrows the suggestions to those containing the value being typed (after the last `;`), ignoring case. */
const lastPartFilter: OptionsFilter = ({ options, search, limit }) => {
  const typed = lastPart(search).trim().toLowerCase();
  const found: ComboboxItem[] = [];
  for (const option of options) {
    if (found.length === limit) break;
    if ('label' in option && option.label.toLowerCase().includes(typed)) found.push(option);
  }
  return found;
};

/**
 * The Value control (design §8.3): free text with suggestions for Equal to and Not equal to, tags with suggestions for
 * the list conditions, plain text for Contains and Does not contain, and none for the null conditions. In the first
 * four a semicolon separates values (owner ruling F31d), and a note under the box says so.
 */
function ValueControl({ side, index, filter, label }: { side: SideKey; index: number; filter: FilterRow; label: string }) {
  const setFilterValues = useAppStore((state) => state.setFilterValues);
  const suggestions = useColumnSuggestions(side, filter.column);
  // The value a chosen suggestion makes: Mantine then reports the suggestion alone through onChange.
  const chosen = useRef<string | null>(null);
  const { data, renderOption } = useMemo(() => {
    const rows = new Map<string, number>();
    for (const suggestion of suggestions) if (!rows.has(suggestion.value)) rows.set(suggestion.value, suggestion.rows);
    const render = ({ option }: ComboboxLikeRenderOptionInput<ComboboxGenericItem>) => (
      <Text size="sm" component="span">
        {option.value}
        <Text span size="sm" c="dimmed">
          {` · ${formatCount(rows.get(option.value) ?? 0)}`}
        </Text>
      </Text>
    );
    return { data: [...rows.keys()], renderOption: render };
  }, [suggestions]);

  const kind = conditionValues(filter.condition);
  const tags = useMemo(() => listTags(filter.values), [filter.values]);
  if (kind === 'none') return null;
  const note = {
    description: SEMICOLON_NOTE,
    inputWrapperOrder: ['label', 'input', 'description', 'error'] as ('label' | 'input' | 'description' | 'error')[],
    descriptionProps: { 'data-testid': 'filter-semicolon-note', mt: 4 },
  };
  if (kind === 'list') {
    return (
      <TagsInput
        aria-label={label}
        data={data}
        // One tag per value: a stored value holding `;` (from a setup file) shows as the values the engine counts.
        value={tags}
        // A semicolon splits values as they are typed; commas never do (`1,250.00` is one value). Pasted text is split
        // by Mantine at semicolons, then here at line breaks too, so a pasted column gives one tag per line.
        splitChars={[';']}
        onChange={(values) => setFilterValues(side, index, values.flatMap(parseListPaste))}
        renderOption={renderOption}
        placeholder={tags.length === 0 ? 'Type a value and press Enter, or paste a column' : undefined}
        maxDropdownHeight={280}
        {...note}
      />
    );
  }
  const value = filter.values[0] ?? '';
  if (filter.condition === 'Contains' || filter.condition === 'Does not contain') {
    return <TextInput aria-label={label} value={value} onChange={(event) => setFilterValues(side, index, [event.currentTarget.value])} placeholder="Text" />;
  }
  return (
    <Autocomplete
      aria-label={label}
      data={data}
      value={value}
      filter={lastPartFilter}
      // Choosing a suggestion replaces only the value being typed, after the last semicolon, and keeps the ones before.
      onOptionSubmit={(option) => {
        const cut = value.lastIndexOf(';');
        chosen.current = cut < 0 ? option : `${value.slice(0, cut + 1)} ${option}`;
      }}
      onChange={(text) => {
        const next = chosen.current ?? text;
        chosen.current = null;
        setFilterValues(side, index, [next]);
      }}
      renderOption={renderOption}
      placeholder="Value"
      maxDropdownHeight={280}
      {...note}
    />
  );
}
