import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { Th } from '@/components/ui/table';
import type { SortDir } from '@/lib/use-sort';
import { cn } from '@/lib/utils';

/**
 * Table header cell that sorts by its column when clicked (arrow shows the current direction).
 * Works with `useSort` (client lists) and with server-side sorting (pass the same state shape).
 */
export function SortHeader<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  align,
  className,
}: {
  label: string;
  sortKey: K;
  sort: { key: string; dir: SortDir };
  onSort: (key: K) => void;
  align?: 'right';
  className?: string;
}) {
  const active = sort.key === sortKey;
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <Th
      className={className}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'hover:text-foreground focus-visible:ring-ring/40 -mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 uppercase outline-none focus-visible:ring-2',
          align === 'right' && 'flex-row-reverse',
          active && 'text-foreground',
        )}
        title={`Ordenar por ${label.toLowerCase()}`}
      >
        {label}
        <Icon className={cn('size-3.5 shrink-0', !active && 'opacity-40')} />
      </button>
    </Th>
  );
}
