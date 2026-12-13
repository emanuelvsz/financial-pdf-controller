import type { SheetRows } from '@/lib/xlsx-read';

export type Subcategory = { name: string; active: boolean };

export type Category = {
  /** Exactly as it must be typed in column F of LANÇAMENTO (the spreadsheet does a VLOOKUP on it). */
  name: string;
  /** Section of the budget: "RENDA", "DESPESAS FIXAS"... */
  group: string;
  kind: 'income' | 'expense';
  active: boolean;
  position: number;
  subcategories: Subcategory[];
};

/** Excel's PROPER(): first letter of each run of letters in upper case, the rest in lower case. */
export function excelProper(text: string): string {
  return text.toLowerCase().replace(/(^|[^\p{L}])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

/**
 * Reads the category tree from the ORÇAMENTO sheet (column A = parent category, B = name).
 * Category names go through PROPER, like the spreadsheet's BASE PAINEL does, because that is
 * the list column F validates against and the VLOOKUP uses.
 */
export function categoriesFromBudget(rows: SheetRows, from = 8, to = 144): Category[] {
  const get = (r: number, col: string) => rows.get(r)?.get(col) ?? '';
  const result: Category[] = [];
  const byRaw = new Map<string, Category>();
  let group = '';
  for (let r = from; r <= to; r++) {
    const a = get(r, 'A');
    const b = get(r, 'B');
    if (!b) continue;
    if (a) {
      byRaw.get(a)?.subcategories.push({ name: b, active: true });
      continue;
    }
    const isParent = get(r + 1, 'A') === b;
    if (!isParent) {
      group = b.trim(); // section header (RENDA, DESPESAS FIXAS, Administrativas...)
      continue;
    }
    const cat: Category = {
      name: excelProper(b),
      group,
      kind: /^(RENDA|NÃO OPERACIONAL)$/.test(group) && /Receita/i.test(b) ? 'income' : 'expense',
      active: true,
      position: result.length,
      subcategories: [],
    };
    byRaw.set(b, cat);
    result.push(cat);
  }
  return result;
}

/** Accounts listed in CONTA-CARTÃO (column B from row 8). */
export function accountsFromSheet(rows: SheetRows): string[] {
  const out: string[] = [];
  for (let r = 8; r < 200; r++) {
    const v = rows.get(r)?.get('B');
    if (!v) break;
    out.push(v);
  }
  return out;
}
