import { Button, Group, Select, Text, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import type { CellClassRules, ColDef, GridApi } from 'ag-grid-community';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GridRow, Results } from '../../../engine';
import { formatCount } from '../../state/messages';
import {
  drillDownAvailable,
  gridColumnHeaders,
  gridFilterActive,
  gridRowPasses,
  gridRowTexts,
  gridViewOptions,
  highlightOf,
  NO_GRID_FILTER,
  type GridFilter,
  type GridView,
} from '../../state/results';
import { DataGrid } from './DataGrid';

interface GridLine {
  row: GridRow;
  texts: Record<string, string>;
}

const highlightRules: CellClassRules<GridLine> = {
  'pramaan-false': (params) => highlightOf(params.value as string) === 'false',
  'pramaan-only-in-comparison': (params) => highlightOf(params.value as string) === 'only-in-comparison',
};

/**
 * The results grid (SPEC §9.2): one row per Comparison key that is `Found` or `Only in Comparison`, with the
 * highlights, the filters (All Match = FALSE, `Only in Comparison`, mismatches in one compare column, and a Key
 * search), and, when a side is aggregated, a drill-down on row click.
 */
export function ResultsGrid({ results, onDrillDown }: { results: Results; onDrillDown: (row: GridRow) => void }) {
  const [filter, setFilter] = useState<GridFilter>(NO_GRID_FILTER);
  const filterRef = useRef(filter);
  const api = useRef<GridApi<GridLine> | null>(null);
  const drillable = drillDownAvailable(results);

  const lines = useMemo(() => results.grid.map((row): GridLine => ({ row, texts: gridRowTexts(row) })), [results]);
  const shown = useMemo(() => results.grid.filter((row) => gridRowPasses(row, filter)).length, [results, filter]);
  const columnDefs = useMemo(
    (): ColDef<GridLine>[] =>
      gridColumnHeaders(results.compareColumns).map((header, i) => ({
        colId: header,
        headerName: header,
        valueGetter: (params) => params.data?.texts[header] ?? '',
        pinned: i === 0 ? 'left' : undefined,
        cellClass: 'pramaan-value',
        cellClassRules: highlightRules,
      })),
    [results],
  );

  // The grid filters through its external filter; it reads the current filter from a ref.
  useEffect(() => {
    filterRef.current = filter;
    api.current?.onFilterChanged();
  }, [filter]);

  const options = gridViewOptions(results.compareColumns);
  return (
    <div>
      <Group gap="sm" mb="sm" align="flex-end" wrap="wrap">
        <Select
          label="Show"
          data={options}
          value={filter.view}
          onChange={(value) => setFilter((current) => ({ ...current, view: (value as GridView | null) ?? 'all' }))}
          allowDeselect={false}
          w={260}
          comboboxProps={{ withinPortal: true }}
        />
        <TextInput
          label="Search Key"
          placeholder="Part of a key"
          leftSection={<IconSearch size={16} />}
          value={filter.search}
          onChange={(event) => {
            const search = event.currentTarget.value;
            setFilter((current) => ({ ...current, search }));
          }}
          w={260}
        />
        <Button variant="subtle" onClick={() => setFilter(NO_GRID_FILTER)} disabled={!gridFilterActive(filter)}>
          Clear filters
        </Button>
        <Text size="sm" c="dimmed" ml="auto" data-testid="grid-count">
          Showing {formatCount(shown)} of {formatCount(results.grid.length)} {results.grid.length === 1 ? 'row' : 'rows'}
        </Text>
      </Group>
      {drillable && (
        <Text size="xs" c="dimmed" mb="xs">
          Click a row to see the source rows that make up each value.
        </Text>
      )}
      <DataGrid<GridLine>
        testId="results-grid"
        rows={lines}
        rowId={(line) => line.row.compositeKey}
        columnDefs={columnDefs}
        emptyText="No keys to show."
        noMatchText="No rows match the filter."
        onGridReady={(event) => {
          api.current = event.api;
        }}
        isExternalFilterPresent={() => gridFilterActive(filterRef.current)}
        doesExternalFilterPass={(node) => (node.data ? gridRowPasses(node.data.row, filterRef.current) : true)}
        rowClass={drillable ? 'pramaan-drillable' : undefined}
        onRowClicked={(event) => {
          if (drillable && event.data) onDrillDown(event.data.row);
        }}
        onCellKeyDown={(event) => {
          const key = (event.event as KeyboardEvent | null | undefined)?.key;
          if (drillable && key === 'Enter' && event.data) onDrillDown(event.data.row);
        }}
        autoSizeStrategy={{ type: 'fitCellContents' }}
      />
    </div>
  );
}
