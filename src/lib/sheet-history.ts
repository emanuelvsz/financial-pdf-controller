import { excelSerialToIso, type Workbook } from '@/lib/xlsx-read';

export type SheetEntry = {
  date: string;
  description: string;
  account: string;
  cents: number;
  category: string;
  subcategory: string;
};

/** Reads the rows already registered in the LANÇAMENTO sheet (B..G from row 8). */
export function readLancamento(wb: Workbook): SheetEntry[] {
  const rows = wb.readSheet('LANÇAMENTO');
  const out: SheetEntry[] = [];
  for (const [r, cols] of rows) {
    if (r < 8) continue;
    const serial = Number(cols.get('B'));
    const value = Number(cols.get('E'));
    if (!Number.isFinite(serial) || !serial || !Number.isFinite(value)) continue;
    out.push({
      date: excelSerialToIso(serial),
      description: cols.get('C') ?? '',
      account: cols.get('D') ?? '',
      cents: Math.round(value * 100),
      category: cols.get('F') ?? '',
      subcategory: cols.get('G') ?? '',
    });
  }
  return out;
}

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Flags statement rows already present in the sheet. Same date + account + value counts once per
 * existing row (two identical Pix on one day need two entries in the sheet).
 */
export function findDuplicates<T extends { date: string; cents: number; account: string }>(
  incoming: T[],
  existing: SheetEntry[],
): Set<T> {
  const pool = new Map<string, number>();
  const key = (e: { date: string; cents: number; account: string }) => `${e.date}|${e.account}|${e.cents}`;
  for (const e of existing) pool.set(key(e), (pool.get(key(e)) ?? 0) + 1);
  const dup = new Set<T>();
  for (const t of incoming) {
    const left = pool.get(key(t)) ?? 0;
    if (left > 0) {
      pool.set(key(t), left - 1);
      dup.add(t);
    }
  }
  return dup;
}

export type HistorySuggestion = { category: string; subcategory: string; share: number };

/**
 * Looks at past entries of the account whose description mentions the counterparty's first name
 * and returns the dominant category, only if it is clearly dominant (>= 60%).
 */
export function suggestFromHistory(
  counterparty: string,
  history: SheetEntry[],
  account: string,
  expense: boolean,
): HistorySuggestion | null {
  const first = normalize(counterparty).split(' ')[0];
  if (!first || first.length < 4) return null;
  const counts = new Map<string, number>();
  let total = 0;
  for (const h of history) {
    if (h.account !== account || h.cents < 0 !== expense) continue;
    if (!normalize(h.description).split(' ').includes(first)) continue;
    total++;
    const k = `${h.category}\u0000${h.subcategory}`;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  if (total < 3) return null;
  const [best, n] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const [category, subcategory] = best.split('\u0000');
  if (!category || n / total < 0.6) return null;
  return { category, subcategory, share: n / total };
}
