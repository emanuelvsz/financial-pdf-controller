import { formatSheetNumber } from '@/lib/money';
import type { PreviewRow } from '@/lib/classify';

export type SheetLine = {
  date: string;
  description: string;
  account: string;
  cents: number;
  category: string;
  subcategory: string;
};

export const SHEET_HEADER = ['DATA', 'DESCRIÇÃO DO LANÇAMENTO', 'CONTA/CARTÃO', 'VALOR', 'CATEGORIA', 'SUB-CATEGORIA'];

const brDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const clean = (s: string) => s.replace(/[\t\r\n]+/g, ' ').trim();

/** Turns the reviewed rows into spreadsheet lines. A transfer with a destination account becomes two lines. */
export function toSheetLines(rows: PreviewRow[]): SheetLine[] {
  const lines: SheetLine[] = [];
  for (const r of rows) {
    if (!r.selected || r.kind === 'ignore') continue;
    const transfer = r.kind === 'transfer';
    lines.push({
      date: r.date,
      description: r.description,
      account: r.account,
      cents: r.cents,
      category: transfer ? '' : r.category,
      subcategory: transfer ? '' : r.subcategory,
    });
    if (transfer && r.counterAccount) {
      lines.push({
        date: r.date,
        description: r.description,
        account: r.counterAccount,
        cents: -r.cents,
        category: '',
        subcategory: '',
      });
    }
  }
  return lines.sort((a, b) => a.date.localeCompare(b.date));
}

/** Tab separated, no header, columns B..G of LANÇAMENTO: paste on the first empty DATA cell. */
export function toTsv(lines: SheetLine[]): string {
  return lines
    .map((l) =>
      [brDate(l.date), clean(l.description), l.account, formatSheetNumber(l.cents), l.category, l.subcategory].join('\t'),
    )
    .join('\n');
}

const csvCell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCsv(lines: SheetLine[]): string {
  const body = lines.map((l) =>
    [brDate(l.date), l.description, l.account, formatSheetNumber(l.cents), l.category, l.subcategory].map(csvCell).join(';'),
  );
  return '﻿' + [SHEET_HEADER.join(';'), ...body].join('\r\n');
}
