// src/components/charts/DataTable.tsx — The sortable table behind every /charts list.
//
// A column carries its own header, comparator and cell; the wrapper, `#` column,
// header state machine and empty row live here.

'use client';

import { useMemo, type MouseEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { EmptyState } from 'wiki-formant/react-server';
import { SortHeader, useTableSort } from 'wiki-formant/react';

// `text` vs `num` decides more than the comparator: a text column opens A–Z on
// first press, a numeric one opens largest first unless it is `ascending`.
export type Column<T> = {
  k: string;
  /** The header text, and the header's accessible name when `header` replaces it with an icon. */
  label: string;
  header?: ReactNode;
  /** On the header cell and the body cells alike; `cellClass` is body-only. A cell
   *  holds its line, so a name that may run long takes `.data-table-name`, never `truncate`. */
  className?: string;
  cellClass?: string | ((row: T) => string | undefined);
  cell: (row: T) => ReactNode;
} & ({ text: (row: T) => string } | { num: (row: T) => number; ascending?: boolean });

export function DataTable<T>({ rows, columns, defaultKey, rowKey, rowId, rowHref, numbered = true, limit, empty }: {
  rows: T[]; columns: Column<T>[]; defaultKey: string; rowKey: (row: T) => string;
  /** An anchor per row, for tables that are linked into. */
  rowId?: (row: T) => string;
  /** The page a press anywhere on a row opens, which one of its cells links to as well. */
  rowHref?: (row: T) => string;
  /** The `#` column, which a phone gives up to the name. A table whose rows carry their own rank turns it off. */
  numbered?: boolean;
  limit?: number | undefined; empty: string;
}) {
  const router = useRouter();
  // A link inside the row keeps its own press.
  const open = (href: string) => (e: MouseEvent) => {
    if ((e.target as Element).closest('a')) return;
    if (e.metaKey || e.ctrlKey) window.open(href);
    else router.push(href);
  };
  const comparators = useMemo(
    () => Object.fromEntries(columns.map(c => [c.k, 'text' in c ? (a: T, b: T) => c.text(a).localeCompare(c.text(b)) : (a: T, b: T) => c.num(a) - c.num(b)] as const)),
    [columns],
  );
  const { sorted, headerProps } = useTableSort(rows, {
    defaultKey,
    comparators,
    defaultDirection: key => (columns.some(c => c.k === key && ('text' in c || c.ascending)) ? 'asc' : 'desc'),
  });
  // The limit slices the sorted rows, not the input: /charts shows the top ten
  // of whichever column the reader picked.
  const shown = limit ? sorted.slice(0, limit) : sorted;

  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {numbered && <th className="data-table-th w-12 hidden-mobile">#</th>}
            {columns.map(c => (
              <SortHeader key={c.k} {...headerProps(c.k)} {...(c.header && { label: c.label })} className={cn('data-table-th', c.className)}>{c.header ?? c.label}</SortHeader>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={rowKey(row)} id={rowId?.(row)} className={cn('data-table-row', rowHref && 'data-table-row--link')} onClick={rowHref && open(rowHref(row))}>
              {numbered && <td className="data-table-td text-text-muted hidden-mobile">{i + 1}</td>}
              {columns.map(c => (
                <td key={c.k} className={cn('data-table-td', c.className, typeof c.cellClass === 'function' ? c.cellClass(row) : c.cellClass)}>{c.cell(row)}</td>
              ))}
            </tr>
          ))}
          {!shown.length && (
            <tr>
              <td colSpan={columns.length + Number(numbered)} className="data-table-td whitespace-normal"><EmptyState title={empty} /></td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
