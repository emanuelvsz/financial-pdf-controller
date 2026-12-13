import { useState } from 'react';

/**
 * Client-side pagination for lists the API returns whole (customers, products, users...).
 * `resetKey` sends the list back to page 1 when the search/filter changes, and the page is
 * clamped if the list shrinks (e.g. after a refetch).
 *
 *   const { items, pagination } = usePaged(data, 15, term);
 *   ... items.map(...) ...  <Pagination {...pagination} />
 */
export function usePaged<T>(list: T[] | undefined, pageSize: number, resetKey: unknown = '') {
  const [state, setState] = useState<{ page: number; key: unknown }>({ page: 1, key: resetKey });
  const requested = Object.is(state.key, resetKey) ? state.page : 1;
  const total = list?.length ?? 0;
  const page = Math.min(requested, Math.max(1, Math.ceil(total / pageSize)));
  return {
    items: list?.slice((page - 1) * pageSize, page * pageSize) ?? [],
    pagination: {
      page,
      pageSize,
      total,
      onPage: (p: number) => setState({ page: p, key: resetKey }),
    },
  };
}
