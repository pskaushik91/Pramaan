import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ActionIcon, Button, Group, Select, Table, Text, Tooltip } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconGripVertical, IconPlus, IconTrash } from '@tabler/icons-react';
import type { AggregationFunction } from '../../engine';
import { useHeaderOptions, useSideLabels } from '../hooks';
import { TABLE_LABEL, functionColumnEnabled, type ComparePairRow, type PairRow, type PairTable, type SideKey } from '../state/setup';
import { useAppStore } from '../store';
import { RoleWithTag } from './SideTag';

const FUNCTIONS: AggregationFunction[] = ['Sum', 'Count', 'Min', 'Max', 'Avg'];

/**
 * The Key Pairs table (SPEC §4.3) or the Compare Pairs table (SPEC §4.5). Rows can be added, removed and reordered by
 * drag and drop or with the move buttons; row order sets the key part order and the compare column order.
 */
export function PairsTable({ table }: { table: PairTable }) {
  const rows: PairRow[] = useAppStore((state) => state.setup[table]);
  const addPair = useAppStore((state) => state.addPair);
  const movePair = useAppStore((state) => state.movePair);
  const enabled = useAppStore((state) => functionColumnEnabled(state.setup));
  const labels = useSideLabels();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const label = TABLE_LABEL[table];
  const isCompare = table === 'comparePairs';

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    movePair(table, rows.findIndex((row) => row.id === active.id), rows.findIndex((row) => row.id === over.id));
  };

  return (
    <div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.map((row) => row.id)} strategy={verticalListSortingStrategy}>
          <Table verticalSpacing="xs" aria-label={label} data-testid={`table-${table}`}>
            <Table.Thead>
              <Table.Tr>
                <Table.Th w={64}>#</Table.Th>
                <Table.Th>
                  <RoleWithTag side="comparison" label={labels?.comparison}>
                    Comparison header
                  </RoleWithTag>
                </Table.Th>
                <Table.Th>
                  <RoleWithTag side="reference" label={labels?.reference}>
                    Reference header
                  </RoleWithTag>
                </Table.Th>
                {isCompare && (
                  <Table.Th w={190}>
                    <Text size="sm" fw={600} c={enabled ? undefined : 'dimmed'}>
                      Aggregation function
                    </Text>
                  </Table.Th>
                )}
                <Table.Th w={120} />
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row, index) => (
                <PairRowView key={row.id} table={table} row={row} index={index} count={rows.length} functionEnabled={enabled} />
              ))}
              {rows.length === 0 && (
                <Table.Tr>
                  <Table.Td colSpan={isCompare ? 5 : 4}>
                    <Text size="sm" c="dimmed">
                      No {label} yet.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </SortableContext>
      </DndContext>
      <Button variant="subtle" size="xs" mt="xs" leftSection={<IconPlus size={14} />} onClick={() => addPair(table)}>
        Add {isCompare ? 'Compare Pair' : 'Key Pair'}
      </Button>
    </div>
  );
}

function PairRowView({ table, row, index, count, functionEnabled }: { table: PairTable; row: PairRow; index: number; count: number; functionEnabled: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: row.id });
  const removePair = useAppStore((state) => state.removePair);
  const movePair = useAppStore((state) => state.movePair);
  const setPairFunction = useAppStore((state) => state.setPairFunction);
  const label = `${TABLE_LABEL[table]} row ${index + 1}`;
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    position: 'relative' as const,
    zIndex: isDragging ? 1 : undefined,
    background: isDragging ? 'var(--mantine-color-indigo-0)' : undefined,
  };

  return (
    <Table.Tr ref={setNodeRef} style={style} data-testid={`${table}-row`}>
      <Table.Td>
        <Group gap={4} wrap="nowrap">
          <ActionIcon
            ref={setActivatorNodeRef}
            variant="subtle"
            color="gray"
            size="sm"
            aria-label={`Drag ${label}`}
            style={{ cursor: 'grab', touchAction: 'none' }}
            {...attributes}
            {...listeners}
          >
            <IconGripVertical size={14} />
          </ActionIcon>
          <Text size="sm" c="dimmed">
            {index + 1}
          </Text>
        </Group>
      </Table.Td>
      <Table.Td>
        <HeaderSelect table={table} index={index} side="comparison" value={row.comparison} label={`${label} Comparison header`} />
      </Table.Td>
      <Table.Td>
        <HeaderSelect table={table} index={index} side="reference" value={row.reference} label={`${label} Reference header`} />
      </Table.Td>
      {table === 'comparePairs' && (
        <Table.Td>
          <Select
            aria-label={`${label} Aggregation function`}
            data={FUNCTIONS}
            value={(row as ComparePairRow).function}
            onChange={(value) => setPairFunction(index, value as AggregationFunction | null)}
            disabled={!functionEnabled}
            placeholder={functionEnabled ? 'Choose' : '—'}
            allowDeselect={false}
          />
        </Table.Td>
      )}
      <Table.Td>
        <Group gap={2} wrap="nowrap" justify="flex-end">
          <Tooltip label="Move up">
            <ActionIcon variant="subtle" color="gray" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => movePair(table, index, index - 1)}>
              <IconArrowUp size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Move down">
            <ActionIcon variant="subtle" color="gray" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => movePair(table, index, index + 1)}>
              <IconArrowDown size={16} />
            </ActionIcon>
          </Tooltip>
          <Tooltip label="Remove">
            <ActionIcon variant="subtle" color="red" aria-label={`Remove ${label}`} onClick={() => removePair(table, index)}>
              <IconTrash size={16} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Table.Td>
    </Table.Tr>
  );
}

function HeaderSelect({ table, index, side, value, label }: { table: PairTable; index: number; side: SideKey; value: string | null; label: string }) {
  const options = useHeaderOptions(side);
  const setPairHeader = useAppStore((state) => state.setPairHeader);
  // A loaded header that row 1 can't confirm yet (its sheet fails the header row checks) is still shown.
  const data = value !== null && !options.includes(value) ? [...options, value] : options;
  return (
    <Select
      aria-label={label}
      data={data}
      value={value}
      onChange={(header) => setPairHeader(table, index, side, header)}
      placeholder={options.length > 0 ? 'Choose a header' : 'Choose the sheet first'}
      clearable
      searchable
      nothingFoundMessage="No matching header"
      maxDropdownHeight={280}
    />
  );
}
