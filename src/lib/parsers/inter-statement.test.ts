import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractPdfLines } from '@/lib/pdf-text';
import { parseInterStatementLines, counterpartyOf } from './inter-statement';

const FIXTURE = 'fixtures/extrato-inter.pdf';

describe('counterpartyOf', () => {
  it('removes the Cp prefix', () => {
    expect(counterpartyOf('Cp :00360305-Adriano Anselmo da Paz')).toBe('Adriano Anselmo da Paz');
  });
  it('handles bank + account + name', () => {
    expect(counterpartyOf('00019 36036226 THEOFANES SILVA')).toBe('THEOFANES SILVA');
  });
});

describe('parseInterStatementLines', () => {
  it('parses a day, fees without quotes and balances', () => {
    const r = parseInterStatementLines([
      '3 de Novembro de 2026 Saldo do dia: -R$ 675,47',
      'Pix enviado: "Cp :01027058-LOJA DOS VEICULOS" -R$ 50,00 -R$ 532,59',
      'Imposto IOF Adicional -R$ 14,82 -R$ 547,41',
    ]);
    expect(r.transactions).toHaveLength(2);
    expect(r.transactions[0]).toMatchObject({ date: '2026-11-03', amountCents: -5000 });
    expect(r.transactions[1]).toMatchObject({ type: 'Imposto IOF Adicional', amountCents: -1482 });
    expect(r.balanceErrors).toHaveLength(0);
  });
});

describe.skipIf(!existsSync(FIXTURE))('real statement', () => {
  it('has coherent balances and ends on the printed total', async () => {
    const lines = await extractPdfLines(new Uint8Array(readFileSync(FIXTURE)), pdfjs);
    const r = parseInterStatementLines(lines);
    expect(r.document).toBe('56.043.222/0001-46');
    expect(r.periodFrom).toBe('2026-10-26');
    expect(r.periodTo).toBe('2026-12-05');
    expect(r.balanceErrors).toEqual([]);
    expect(r.transactions.length).toBeGreaterThan(60);
    expect(r.transactions.at(-1)?.balanceCents).toBe(7414);
    expect(r.finalBalanceCents).toBe(7414);
    // The 10/11 day crosses a page break: both pages must be present.
    expect(r.transactions.filter((t) => t.date === '2026-11-10')).toHaveLength(5);
  });
});
