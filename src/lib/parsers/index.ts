import { extractPdfLines, extractPdfStreamLines } from '@/lib/pdf-text';
import { parseBradescoStatementLines } from '@/lib/parsers/bradesco-statement';
import { parseInterStatementLines, type Bank, type ParsedStatement } from '@/lib/parsers/inter-statement';

type PdfModule = typeof import('pdfjs-dist');

export const BANK_LABEL: Record<Bank, string> = { inter: 'Banco Inter PJ', bradesco: 'Bradesco PJ' };

/** Which bank issued the statement, from its own text. */
export function detectBank(lines: string[]): Bank | null {
  const text = lines.slice(0, 60).join('\n');
  if (/Saldo do dia|Institui[çc][ãa]o:\s*Banco Inter|Saldo bloqueado/i.test(text)) return 'inter';
  if (/Extrato de:\s*Ag|Dcto\.|Extrato \(Últimos Lançamentos\)/i.test(text)) return 'bradesco';
  return null;
}

/** Reads a statement PDF from any supported bank. */
export async function parseStatementPdf(data: ArrayBuffer | Uint8Array, pdfjs: PdfModule): Promise<ParsedStatement> {
  const stream = await extractPdfStreamLines(data, pdfjs);
  const bank = detectBank(stream);
  if (bank === 'bradesco') return parseBradescoStatementLines(stream);
  if (bank === 'inter') return parseInterStatementLines(await extractPdfLines(data, pdfjs));
  throw new Error('Não reconheci este PDF. Use o extrato do Banco Inter ou do Bradesco.');
}
