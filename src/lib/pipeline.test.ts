import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPdfLines } from '@/lib/pdf-text';
import { parseInterStatementLines } from '@/lib/parsers/inter-statement';
import { classify, type Rule } from '@/lib/classify';
import { findDuplicates, readLancamento } from '@/lib/sheet-history';
import { openWorkbook } from '@/lib/xlsx-read';
import { toSheetLines, toTsv } from '@/lib/sheet-export';
import rules from '@/data/rules.seed.json';
import categories from '@/data/categories.seed.json';

const PDF = 'fixtures/extrato-inter.pdf';
const XLS = 'fixtures/planilha.xlsm';

describe.skipIf(!existsSync(PDF) || !existsSync(XLS))('pipeline on real files', () => {
  it('classifies, dedupes and exports', async () => {
    const st = parseInterStatementLines(await extractPdfLines(new Uint8Array(readFileSync(PDF)), pdfjs));
    const history = readLancamento(openWorkbook(new Uint8Array(readFileSync(XLS))));
    expect(history.length).toBeGreaterThan(1000);

    const valid = new Set(categories.map((c) => c.name));
    const rows = st.transactions.map((t) => ({
      ...classify(t, { rules: rules as Rule[], history, validCategories: valid }),
      selected: true,
      duplicate: false,
    }));
    // Every suggested category must exist in the sheet.
    for (const r of rows) if (r.category) expect(valid.has(r.category)).toBe(true);

    // The sheet's Inter PJ entries end on 23/10, before the statement window: nothing to flag.
    expect(findDuplicates(rows, history).size).toBe(0);
    // Pretend the first 5 rows (one pair identical in date/value) were already typed in.
    const typed = rows.slice(0, 5).map((r) => ({ date: r.date, account: r.account, cents: r.cents, description: '', category: '', subcategory: '' }));
    expect(findDuplicates(rows, typed).size).toBe(5);
    const dups = new Set<unknown>();
    console.log({ total: rows.length, uncategorized: rows.filter((r) => r.kind !== 'transfer' && !r.category).length });

    const lines = toSheetLines(rows);
    expect(toTsv(lines).split('\n').every((l) => l.split('\t').length === 6)).toBe(true);
    console.log(rows.filter((r) => !dups.has(r)).slice(0, 40).map((r) => `${r.date} ${r.kind} ${r.cents} | ${r.description} | ${r.category}/${r.subcategory} | ${r.counterAccount} [${r.source}]`).join('\n'));
  });
});

describe.skipIf(!existsSync('fixtures/extrato-bradesco.pdf') || !existsSync(XLS))('pipeline on the Bradesco statement', () => {
  it('classifies with Bradesco rules and never posts the other bank leg', async () => {
    const { parseStatementPdf } = await import('@/lib/parsers');
    const st = await parseStatementPdf(new Uint8Array(readFileSync('fixtures/extrato-bradesco.pdf')), pdfjs);
    const history = readLancamento(openWorkbook(new Uint8Array(readFileSync(XLS))));
    const valid = new Set(categories.map((c) => c.name));
    const rows = st.transactions.map((t) => ({
      ...classify(t, { account: st.account, bank: st.bank, rules: rules as Rule[], history, validCategories: valid }),
      selected: true,
      duplicate: false,
    }));
    expect(rows.every((r) => r.account === 'BRADESCO')).toBe(true);
    for (const r of rows) if (r.category) expect(valid.has(r.category)).toBe(true);
    const lines = toSheetLines(rows);
    // Only the Bradesco leg of transfers (Inter and Bradesco are both imported).
    expect(lines.every((l) => l.account === 'BRADESCO')).toBe(true);
    const by = (k: string) => rows.filter((r) => r.raw.type === k);
    expect(by('Rentabilidade invest fácil').every((r) => r.category === 'Receita Não Operacional')).toBe(true);
    expect(by('Pagamento de tributo')[0]).toMatchObject({ category: 'Tributos', subcategory: 'Imposto', description: 'IMPOSTO SEFAZ (DAR)' });
    expect(by('Tarifa bancária').every((r) => r.category === 'Financeiro_(Variável)')).toBe(true);
    const self = rows.filter((r) => r.kind === 'transfer');
    expect(self.length).toBeGreaterThan(5);
    console.log({
      total: rows.length,
      transfers: self.length,
      uncategorized: rows.filter((r) => r.kind !== 'transfer' && !r.category).length,
      duplicatesInSheet: findDuplicates(rows, history).size,
    });
    console.log(rows.filter((r) => r.kind !== 'income' || r.cents < 10).slice(0, 14).map((r) => `${r.date} ${r.kind} ${r.cents} | ${r.description} | ${r.category}/${r.subcategory}`).join('\n'));
  });
});
