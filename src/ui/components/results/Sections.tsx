/** The Duplicates, Exceptions and Data issues sections of the results screen (SPEC §9.3). */
import { Anchor, Button, Group, Select, Text } from '@mantine/core';
import type { ColDef, GridApi } from 'ag-grid-community';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DataIssueType, Results, Side } from '../../../engine';
import { useLabelTitle } from '../../labelTitle';
import { screenLabels } from '../../state/labels';
import { formatCount } from '../../state/messages';
import {
  dataIssueLines,
  dataIssuePasses,
  dataIssueSideOptions,
  dataIssueTypeOptions,
  duplicateLines,
  duplicateRowCountHeaders,
  exceptionLines,
  exceptionsDescription,
  type DataIssueFilter,
  type DataIssueLine,
  type DuplicateLine,
  type ExceptionLine,
} from '../../state/results';
import { useAppStore } from '../../store';
import { DataGrid } from './DataGrid';
import { SectionNote } from './SectionNote';

/** Duplicates: every duplicate key, with its sides, row counts and handling; each key opens Duplicate Review. */
export function DuplicatesSection({ results }: { results: Results }) {
  const openRunReview = useAppStore((state) => state.openRunReview);
  const labels = useMemo(() => screenLabels(results.setup), [results]);
  const labelTitle = useLabelTitle();
  const lines = useMemo(() => duplicateLines(results, labels), [results, labels]);
  const columnDefs = useMemo((): ColDef<DuplicateLine>[] => {
    const [comparisonRows, referenceRows] = duplicateRowCountHeaders(labels);
    const tooltip = (params: { value?: unknown }) => labelTitle(String(params.value ?? ''));
    return [
      {
        colId: 'Key',
        headerName: 'Key',
        valueGetter: (params) => params.data?.key ?? '',
        cellRenderer: (params: { data?: DuplicateLine }) =>
          params.data ? (
            <Anchor component="button" type="button" fz="sm" style={{ whiteSpace: 'pre' }} onClick={() => openRunReview(params.data!.compositeKey)}>
              {params.data.key}
            </Anchor>
          ) : null,
        pinned: 'left',
      },
      { colId: 'Repeats in', headerName: 'Repeats in', valueGetter: (params) => params.data?.repeatsOn ?? '', tooltip },
      { colId: 'Comparison rows', headerName: comparisonRows, headerTooltip: labelTitle(comparisonRows), valueGetter: (params) => (params.data ? formatCount(params.data.comparisonRows) : '') },
      { colId: 'Reference rows', headerName: referenceRows, headerTooltip: labelTitle(referenceRows), valueGetter: (params) => (params.data ? formatCount(params.data.referenceRows) : '') },
      { colId: 'Handling Applied', headerName: 'Handling Applied', valueGetter: (params) => params.data?.handling ?? '', tooltip },
    ];
  }, [openRunReview, labels, labelTitle]);
  return (
    <div>
      <SectionNote testId="duplicates-description">
        Keys that repeat on a side that is not aggregated. Click a key to open the Duplicate Review screen.
      </SectionNote>
      <DataGrid<DuplicateLine>
        testId="duplicates-table"
        rows={lines}
        rowId={(line) => line.compositeKey}
        columnDefs={columnDefs}
        emptyText="No duplicate keys."
        autoSizeStrategy={{ type: 'fitGridWidth' }}
      />
    </div>
  );
}

/** Exceptions: the keys with the status `Only in Reference`, with their Reference source rows and compare values. */
export function ExceptionsSection({ results }: { results: Results }) {
  const lines = useMemo(() => exceptionLines(results), [results]);
  const description = exceptionsDescription(results, screenLabels(results.setup));
  const columnDefs = useMemo(
    (): ColDef<ExceptionLine>[] => [
      { colId: 'Key', headerName: 'Key', valueGetter: (params) => params.data?.key ?? '', pinned: 'left', cellClass: 'pramaan-value' },
      { colId: 'Source Row', headerName: 'Source Row', valueGetter: (params) => params.data?.sourceRows ?? '' },
      ...results.compareColumns.map(
        (column): ColDef<ExceptionLine> => ({
          colId: `value:${column}`,
          headerName: column,
          valueGetter: (params) => params.data?.values[column] ?? '',
          cellClass: 'pramaan-value',
        }),
      ),
    ],
    [results],
  );
  return (
    <div>
      <SectionNote testId="exceptions-description" title={description.summary} guide={description.guide}>
        {description.intro.map((part, i) =>
          part.strong ? (
            <Text key={i} span inherit fw={500} c="var(--mantine-color-text)" component="strong">
              {part.text}
            </Text>
          ) : (
            part.text
          ),
        )}
      </SectionNote>
      <DataGrid<ExceptionLine>
        testId="exceptions-table"
        rows={lines}
        rowId={(line) => line.compositeKey}
        columnDefs={columnDefs}
        emptyText={description.emptyText}
        autoSizeStrategy={{ type: 'fitCellContents' }}
      />
    </div>
  );
}

const NO_ISSUE_FILTER: DataIssueFilter = { type: null, side: null };

/** Data issues: every data issue, filterable by issue type and side. */
export function DataIssuesSection({ results }: { results: Results }) {
  const [filter, setFilter] = useState<DataIssueFilter>(NO_ISSUE_FILTER);
  const filterRef = useRef(filter);
  const api = useRef<GridApi<DataIssueLine> | null>(null);
  const labels = useMemo(() => screenLabels(results.setup), [results]);
  const labelTitle = useLabelTitle();
  const lines = useMemo(() => dataIssueLines(results, labels), [results, labels]);
  const shown = lines.filter((line) => dataIssuePasses(line, filter)).length;
  const columnDefs = useMemo(
    (): ColDef<DataIssueLine>[] => [
      { colId: 'Side', headerName: 'Side', valueGetter: (params) => params.data?.sideLabel ?? '', tooltip: (params) => labelTitle(String(params.value ?? '')) },
      { colId: 'Source Row', headerName: 'Source Row', valueGetter: (params) => params.data?.sourceRows ?? '' },
      { colId: 'Column', headerName: 'Column', valueGetter: (params) => params.data?.column ?? '', cellClass: 'pramaan-value' },
      { colId: 'Original Value', headerName: 'Original Value', valueGetter: (params) => params.data?.value ?? '', cellClass: 'pramaan-value' },
      { colId: 'Issue Type', headerName: 'Issue Type', valueGetter: (params) => params.data?.type ?? '' },
    ],
    [labelTitle],
  );

  useEffect(() => {
    filterRef.current = filter;
    api.current?.onFilterChanged();
  }, [filter]);

  const active = filter.type !== null || filter.side !== null;
  return (
    <div>
      <Group gap="sm" mb="sm" align="flex-end" wrap="wrap">
        <Select
          label="Issue type"
          placeholder="All issue types"
          data={dataIssueTypeOptions(results)}
          value={filter.type}
          onChange={(value) => setFilter((current) => ({ ...current, type: value as DataIssueType | null }))}
          clearable
          w={320}
        />
        <Select
          label="Side"
          placeholder="Both sides"
          data={dataIssueSideOptions(labels)}
          value={filter.side}
          onChange={(value) => setFilter((current) => ({ ...current, side: value as Side | null }))}
          clearable
          w={200}
        />
        <Button variant="subtle" onClick={() => setFilter(NO_ISSUE_FILTER)} disabled={!active}>
          Clear filters
        </Button>
        <Text size="sm" c="dimmed" ml="auto" data-testid="data-issues-count">
          Showing {formatCount(shown)} of {formatCount(lines.length)} {lines.length === 1 ? 'issue' : 'issues'}
        </Text>
      </Group>
      <DataGrid<DataIssueLine>
        testId="data-issues-table"
        rows={lines}
        rowId={(line) => line.id}
        columnDefs={columnDefs}
        emptyText="No data issues."
        noMatchText="No data issues match the filter."
        onGridReady={(event) => {
          api.current = event.api;
        }}
        isExternalFilterPresent={() => filterRef.current.type !== null || filterRef.current.side !== null}
        doesExternalFilterPass={(node) => (node.data ? dataIssuePasses(node.data, filterRef.current) : true)}
        autoSizeStrategy={{ type: 'fitGridWidth' }}
      />
    </div>
  );
}
