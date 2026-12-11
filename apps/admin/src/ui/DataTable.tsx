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
import { Button } from './Button';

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
}: DataTableProps<T>) {
  const table = useTable({
    features: tableFeatureSet,
    columns,
    data,
    getRowId: (row: T) => rowKey(row),
  });

  if (data.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="overflow-hidden card">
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
                          className="inline-flex items-center gap-1 hover:text-ink"
                        >
                          <table.FlexRender header={header} />
                          <span aria-hidden="true" className="w-2 text-[10px]">
                            {sorted === 'asc' ? '↑' : sorted === 'desc' ? '↓' : ''}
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
            Показать ещё
          </Button>
        </div>
      )}
    </div>
  );
}
