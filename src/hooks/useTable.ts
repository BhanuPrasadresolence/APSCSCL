// Search + sort + pagination state for any table. Pure client-side over an already-filtered list.
import { useEffect, useMemo, useState } from 'react';

export type SortDir = 'asc' | 'desc';
export interface TableColumnAccess<T> { key: string; sortValue?: (row: T) => string | number | null | undefined; searchValue?: (row: T) => string }

export function useTable<T>(rows: T[] | undefined, columns: TableColumnAccess<T>[], opts: { pageSize?: number; initialSort?: { key: string; dir: SortDir } } = {}) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: SortDir } | null>(opts.initialSort ?? null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(opts.pageSize ?? 10);

  const filtered = useMemo(() => {
    const list = rows ?? [];
    const q = search.trim().toLowerCase();
    let out = q ? list.filter((r) => columns.some((c) => (c.searchValue?.(r) ?? '').toLowerCase().includes(q))) : list;
    if (sort) {
      const col = columns.find((c) => c.key === sort.key);
      if (col?.sortValue) {
        const f = col.sortValue;
        out = [...out].sort((a, b) => {
          const va = f(a); const vb = f(b);
          if (va === vb) return 0; if (va === null || va === undefined || (typeof va === 'number' && Number.isNaN(va))) return 1; if (vb === null || vb === undefined || (typeof vb === 'number' && Number.isNaN(vb))) return -1;
          const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
          return sort.dir === 'asc' ? cmp : -cmp;
        });
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  useEffect(() => { if (page > pageCount) setPage(1); }, [page, pageCount]);
  useEffect(() => { setPage(1); }, [search, rows]);
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const toggleSort = (key: string) => setSort((s) => (s?.key === key ? (s.dir === 'desc' ? { key, dir: 'asc' } : null) : { key, dir: 'desc' }));

  return { search, setSearch, sort, toggleSort, page, setPage, pageSize, setPageSize, pageCount, filtered, pageRows, total: filtered.length };
}
