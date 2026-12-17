// Generic table with search, sorting, pagination, CSV export, row selection and empty state.
import type { ReactNode } from 'react';
import { useTable, type SortDir } from '@/hooks/useTable';
import { exportCsv } from '@/utils/csv';
import { Empty } from '../common/ui';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T, index: number) => ReactNode;
  sortValue?: (row: T) => string | number | null | undefined;
  searchValue?: (row: T) => string;
  /** plain value used for CSV export; falls back to sortValue / searchValue */
  exportValue?: (row: T) => string | number | null | undefined;
  num?: boolean;
  hidden?: boolean;
}

export function DataTable<T>({ rows, columns, rowKey, onRowClick, selectedKey, pageSize = 10, searchable = true, searchPlaceholder = 'Search…', tools, exportName, initialSort, noun = 'records', highlight, footer }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; onRowClick?: (row: T) => void; selectedKey?: string; pageSize?: number;
  searchable?: boolean; searchPlaceholder?: string; tools?: ReactNode; exportName?: string; initialSort?: { key: string; dir: SortDir }; noun?: string;
  highlight?: (row: T) => boolean; footer?: ReactNode;
}) {
  const t = useTable(rows, columns, { pageSize, initialSort });
  const visible = columns.filter((c) => !c.hidden);
  const pages = pageList(t.page, t.pageCount);
  const doExport = () => exportCsv(`${exportName}.csv`, columns.map((c) => c.header), t.filtered.map((r) => columns.map((c) => (c.exportValue ?? c.sortValue ?? c.searchValue)?.(r) ?? '')));
  const from = t.total ? (t.page - 1) * t.pageSize + 1 : 0;

  return (
    <div>
      {(searchable || tools || exportName) && (
        <div className="table-tools">
          {searchable && <input className="input grow" type="search" placeholder={searchPlaceholder} aria-label={searchPlaceholder} value={t.search} onChange={(e) => t.setSearch(e.target.value)} />}
          {tools}
          {exportName && <button type="button" className="btn" onClick={doExport} disabled={!t.total}>⇩ Export CSV</button>}
        </div>
      )}
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {visible.map((c) => (
                <th key={c.key} className={c.num ? 'num' : ''} aria-sort={t.sort?.key === c.key ? (t.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sortValue ? <button type="button" onClick={() => t.toggleSort(c.key)}>{c.header} {t.sort?.key === c.key ? (t.sort.dir === 'asc' ? '↑' : '↓') : '↕'}</button> : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.pageRows.map((r, i) => {
              const k = rowKey(r);
              return (
                <tr key={k} className={`${onRowClick ? 'click' : ''} ${selectedKey === k ? 'sel' : ''} ${highlight?.(r) ? 'hl' : ''}`} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                  {visible.map((c) => <td key={c.key} className={c.num ? 'num' : ''}>{c.cell(r, from + i - 1)}</td>)}
                </tr>
              );
            })}
          </tbody>
          {footer && <tfoot>{footer}</tfoot>}
        </table>
      </div>
      {!t.total && <Empty />}
      <div className="pager">
        <span>Showing {from}–{Math.min(t.page * t.pageSize, t.total)} of {t.total} {noun}</span>
        <label>Rows{' '}
          <select value={t.pageSize} onChange={(e) => { t.setPageSize(Number(e.target.value)); t.setPage(1); }} aria-label="Rows per page">
            {[...new Set([5, 10, 20, 50, pageSize])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <nav aria-label="Pagination">
          <button type="button" onClick={() => t.setPage(t.page - 1)} disabled={t.page <= 1} aria-label="Previous page">‹</button>
          {pages.map((p, i) => p === null ? <span key={`g${i}`}>…</span> : <button type="button" key={p} className={p === t.page ? 'active' : ''} onClick={() => t.setPage(p)}>{p}</button>)}
          <button type="button" onClick={() => t.setPage(t.page + 1)} disabled={t.page >= t.pageCount} aria-label="Next page">›</button>
        </nav>
      </div>
    </div>
  );
}

function pageList(page: number, count: number): (number | null)[] {
  const set = [...new Set([1, page - 1, page, page + 1, count])].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  set.forEach((p, i) => { if (i && p - set[i - 1] > 1) out.push(null); out.push(p); });
  return out;
}
