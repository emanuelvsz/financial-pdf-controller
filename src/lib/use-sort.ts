import { useMemo, useState } from 'react';

export type SortDir = 'asc' | 'desc';
export interface SortState<K extends string = string> {
  key: K;
  dir: SortDir;
}

/** State after clicking a column header: flips the direction of the active column. */
export function nextSort<K extends string>(
  current: { key: string; dir: SortDir },
  key: K,
  descFirst: readonly K[] = [],
): SortState<K> {
  if (current.key === key) return { key, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { key, dir: descFirst.includes(key) ? 'desc' : 'asc' };
}

/**
 * Sorting state for a table header. Clicking a column sorts by it; clicking the active column
 * flips the direction. Columns listed in `descFirst` (numbers, dates) start from the largest.
 *
 *   const sort = useSort<'name' | 'total'>({ key: 'total', dir: 'desc' }, ['total']);
 */
export function useSort<K extends string>(initial: SortState<K>, descFirst: K[] = []) {
  const [sort, setSort] = useState<SortState<K>>(initial);
  const toggle = (key: K) => setSort((s) => nextSort(s, key, descFirst));
  return { sort, toggle, setSort, resetKey: `${sort.key}:${sort.dir}` };
}

type Value = string | number | boolean | null | undefined;

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

function compare(a: Value, b: Value): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  return collator.compare(String(a), String(b));
}

/**
 * Sorts a copy of `rows` by the column in `sort`, using `accessors[key](row)`. Empty values
 * (null/undefined/"") always go last. The sort is stable: ties keep the order the list came in.
 */
export function useSorted<T, K extends string>(
  rows: T[] | undefined,
  sort: SortState<K>,
  accessors: Record<K, (row: T) => Value>,
): T[] | undefined {
  return useMemo(() => {
    if (!rows) return rows;
    const get = accessors[sort.key];
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((x, y) => {
      const a = get(x);
      const b = get(y);
      const aEmpty = a === null || a === undefined || a === '';
      const bEmpty = b === null || b === undefined || b === '';
      if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1;
      return sign * compare(a, b);
    });
    // `accessors` is a literal recreated on every render; the sort depends on the rows and state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort.key, sort.dir]);
}
