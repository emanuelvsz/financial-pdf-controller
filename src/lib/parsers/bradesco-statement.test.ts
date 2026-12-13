import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseStatementPdf } from '@/lib/parsers';
import { bradescoCounterparty, parseBradescoStatementLines } from './bradesco-statement';

const FIXTURE = 'fixtures/extrato-bradesco.pdf';

describe('parseBradescoStatementLines', () => {
  it('reads two-line entries, one-line entries and page-break rows', () => {
    const r = parseBradescoStatementLines([
      '15/07/2026 SALDO ANTERIOR 0,00',
      '17/08/2026 PIX RECEBIDO',
      'REM: Lucas Balbino Santos 17/08 920443 400,00 400,00',
      'PIX ENVIADO',
      'DES: Hp Parafusos Ltda 18/08',
      '1411588 -270,00 130,00',
      'RENTAB.INVEST FACILCRED* 1734206 0,01 130,01',
      'TARIFA BANCARIA',
      'CESTA PJ FACIL 1 10926 -168,50 -38,49',
    ]);
    expect(r.transactions.map((t) => [t.type, t.amountCents, t.counterparty])).toEqual([
      ['Pix recebido', 40000, 'Lucas Balbino Santos'],
      ['Pix enviado', -27000, 'Hp Parafusos Ltda'],
      ['Rentabilidade invest fácil', 1, ''],
      ['Tarifa bancária', -16850, ''],
    ]);
    expect(r.balanceErrors).toEqual([]);
  });
  it('keeps identical entries of one table but drops lines repeated in a later table', () => {
    const r = parseBradescoStatementLines([
      '01/09/2026 SALDO ANTERIOR 10,00',
      'TARIFA BANCARIA',
      '17/09/2026 TRANSF PGTO PIX 120926 -1,75 8,25',
      'TARIFA BANCARIA',
      'TRANSF PGTO PIX 120926 -1,75 6,50',
      'Total 0,00 -3,50 6,50',
      'Últimos Lançamentos',
      '17/09/2026 SALDO ANTERIOR 8,25',
      'TARIFA BANCARIA',
      'TRANSF PGTO PIX 120926 -1,75 6,50',
    ]);
    expect(r.transactions).toHaveLength(2);
    expect(r.balanceErrors).toEqual([]);
  });
  it('strips the prefix and the date from the counterparty', () => {
    expect(bradescoCounterparty('DES: LIRA LOCACOES LTDA 15/08')).toBe('LIRA LOCACOES LTDA');
  });
});

describe.skipIf(!existsSync(FIXTURE))('real Bradesco statement', () => {
  it('has coherent balances, no repeated lines and ends on the printed balance', async () => {
    const r = await parseStatementPdf(new Uint8Array(readFileSync(FIXTURE)), pdfjs);
    expect(r.bank).toBe('bradesco');
    expect(r.document).toBe('056.043.222/0001-46');
    expect(r.balanceErrors).toEqual([]);
    expect(r.transactions.at(-1)?.balanceCents).toBe(79270);
    expect(r.finalBalanceCents).toBe(79270);
    // The 25/09 yield appears in both tables of the PDF but is one entry.
    expect(r.transactions.filter((t) => t.date === '2026-09-25' && t.type === 'Rentabilidade invest fácil')).toHaveLength(1);
    expect(r.periodFrom).toBe('2026-08-17');
    expect(r.periodTo).toBe('2026-09-29');
    const sum = r.transactions.reduce((n, t) => n + t.amountCents, 0);
    expect(sum).toBe(79270); // opening balance is 0,00
    console.log(r.transactions.length, 'lançamentos');
  });
  it('still reads the Inter statement', async () => {
    const f = 'fixtures/extrato-inter.pdf';
    if (!existsSync(f)) return;
    const r = await parseStatementPdf(new Uint8Array(readFileSync(f)), pdfjs);
    expect(r.bank).toBe('inter');
    expect(r.account).toBe('BANCO INTER P.J.');
  });
});
