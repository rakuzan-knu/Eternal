import {
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from '@tanstack/react-table';
import type { ReactNode } from 'react';
import { downloadXlsx, printPdf, type Cell } from '@/lib/export';
import { Button } from './Button';
import { Icon } from './Icon';
import { tr } from '@/i18n';

export const tableFeatureSet = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

export type Column<T extends RowData> = ColumnDef<typeof tableFeatureSet, T>;

interface DataTableProps<T extends RowData> {
  label: string;
  columns: Column<T>[];
  data: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** File name for Excel/PDF export; omit to hide the export buttons. */
  exportName?: string;
}

export function DataTable<T extends RowData>({
  label,
  columns,
  data,
  rowKey,
  onRowClick,
  empty,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  exportName,
}: DataTableProps<T>) {
  const table = useTable({
    features: tableFeatureSet,
    columns,
    data,
    getRowId: (row: T) => rowKey(row),
  });

  if (data.length === 0 && empty) return <>{empty}</>;

  const toCell = (value: unknown): Cell => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')
      return value;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map((v) => String(toCell(v))).join(', ');
    if (typeof value === 'object') {
      const o = value as Record<string, unknown>;
      return String(o.username ?? o.name ?? o.title ?? o.id ?? '');
    }
    return String(value);
  };
  const exportXlsx = () => {
    const columns = table.getAllLeafColumns().filter((c) => c.accessorFn);
    const header = columns.map((c) =>
      typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id,
    );
    const rows = table
      .getRowModel()
      .rows.map((row) => columns.map((c) => toCell(row.getValue(c.id))));
    downloadXlsx(exportName ?? 'export', [{ name: label, header, rows }]);
  };

  return (
    <div className="overflow-hidden card">
      {exportName && (
        <div className="no-print flex items-center justify-between gap-2 border-b border-line/70 px-4 py-2">
          <span className="text-xs text-muted tabular-nums">
            {data.length} {hasMore ? tr('loaded, more available') : tr('total')}
          </span>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={exportXlsx}
              aria-label={tr('Download “{{v0}}” as Excel', { v0: label })}
            >
              <Icon name="download" size={13} /> Excel
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => printPdf(label)}
              aria-label={tr('Save “{{v0}}” as PDF', { v0: label })}
            >
              PDF
            </Button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table aria-label={label} className="w-full border-collapse text-left text-[13px]">
          <thead className="border-b border-line bg-white/[0.02]">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const sortable = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={
                        sorted === 'asc'
                          ? 'ascending'
                          : sorted === 'desc'
                            ? 'descending'
                            : undefined
                      }
                      className="h-10 px-4 text-[11px] font-semibold tracking-wide whitespace-nowrap text-faint uppercase"
                    >
                      {header.isPlaceholder ? null : sortable ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="group/th inline-flex items-center gap-1 hover:text-ink"
                          title={tr('Click to sort')}
                        >
                          <table.FlexRender header={header} />
                          <span
                            aria-hidden="true"
                            className={`w-2 text-[10px] ${sorted ? 'text-ink' : 'opacity-40 group-hover/th:opacity-100'}`}
                          >
                            {sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : '↕'}
                          </span>
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr
                key={row.id}
                onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                className={`border-b border-line/70 last:border-0 ${onRowClick ? 'cursor-pointer hover:bg-violet-500/[0.05]' : ''}`}
              >
                {row.getAllCells().map((cell) => (
                  <td key={cell.id} className="h-12 px-4 align-middle">
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasMore && onLoadMore && (
        <div className="flex justify-center border-t border-line p-2">
          <Button variant="ghost" size="sm" busy={loadingMore} onClick={onLoadMore}>
            {tr('Show more')}
          </Button>
        </div>
      )}
    </div>
  );
}
