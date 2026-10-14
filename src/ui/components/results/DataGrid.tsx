/**
 * The results screens' tables (SPEC §9.2, §9.3), on AG Grid Community. One wrapper keeps every table alike: the
 * app's theme and font (no font is fetched), the spec's column order (columns can be resized, not moved or sorted),
 * every column in the DOM, and rows in DOM order. A short table grows to fit its rows; a long one scrolls inside a
 * fixed height, where the grid renders only the rows in view.
 */
import {
  CellStyleModule,
  ClientSideRowModelModule,
  ColumnAutoSizeModule,
  ExternalFilterModule,
  LocaleModule,
  ModuleRegistry,
  RowStyleModule,
  themeQuartz,
  TooltipModule,
  ValidationModule,
  type ColDef,
  type GetRowIdFunc,
} from 'ag-grid-community';
import { AgGridReact, type AgGridReactProps } from 'ag-grid-react';
import '../../results.css';

// Only the grid features the tables use; in development the validation module reports a feature whose module is missing.
ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  ExternalFilterModule,
  CellStyleModule,
  RowStyleModule,
  ColumnAutoSizeModule,
  LocaleModule,
  TooltipModule,
  ...(import.meta.env.DEV ? [ValidationModule] : []),
]);

const gridTheme = themeQuartz.withParams({
  fontFamily: 'inherit',
  fontSize: 13,
  accentColor: '#4c6ef5',
  headerFontWeight: 600,
  headerBackgroundColor: '#f8f9fa',
  borderColor: '#e9ecef',
  wrapperBorderRadius: 8,
  spacing: 6,
});

/** Above this many rows a table scrolls inside a fixed height instead of growing to fit. */
const AUTO_HEIGHT_ROWS = 100;

const defaultColDef: ColDef = { sortable: false, resizable: true, suppressHeaderMenuButton: true, minWidth: 80 };

export interface DataGridProps<T> extends Omit<AgGridReactProps<T>, 'rowData' | 'getRowId' | 'theme'> {
  rows: T[];
  rowId: (row: T) => string;
  testId: string;
  /** Shown when the table has no rows, and when a filter leaves none. */
  emptyText: string;
  noMatchText?: string;
}

export function DataGrid<T>({ rows, rowId, testId, emptyText, noMatchText, ...props }: DataGridProps<T>) {
  const auto = rows.length <= AUTO_HEIGHT_ROWS;
  const getRowId: GetRowIdFunc<T> = (params) => rowId(params.data);
  return (
    <div data-testid={testId} style={auto ? undefined : { height: 600 }}>
      <AgGridReact<T>
        theme={gridTheme}
        rowData={rows}
        getRowId={getRowId}
        domLayout={auto ? 'autoHeight' : 'normal'}
        defaultColDef={defaultColDef}
        suppressColumnVirtualisation
        ensureDomOrder
        enableCellTextSelection
        suppressMovableColumns
        localeText={{ noRowsToShow: emptyText, noMatchingRows: noMatchText ?? emptyText }}
        // Hover text (a shortened side label in full, SPEC §2) shows as the browser's own tooltip.
        enableBrowserTooltips
        {...props}
      />
    </div>
  );
}
