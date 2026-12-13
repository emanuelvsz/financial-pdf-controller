import { parseBRL } from '@/lib/money';
import type { ParsedStatement, RawTransaction } from '@/lib/parsers/inter-statement';

const MONEY = String.raw`-?[\d.]+,\d{2}`;
/** "<detail> <docto> <amount> <balance>"; the detail may be empty on a page break. */
const ROW_RE = new RegExp(String.raw`^(?:(.*?)\s+)?(\d{3,})\s+(${MONEY})\s+(${MONEY})$`);
const DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})\s*(.*)$/;

const STOP_RE = /^(Lançamentos Futuros|Saldos Invest)/i;
const IGNORE_RE = /^(Total\b|Últimos Lançamentos|Data\s+Lançamento|Os dados acima|Extrato \()/i;

/** "REM: Lucas Balbino Santos 17/08" -> "Lucas Balbino Santos" */
export function bradescoCounterparty(detail: string): string {
  return detail.replace(/^(REM|DES):\s*/i, '').replace(/\s+\d{2}\/\d{2}$/, '').trim();
}

function canonicalType(title: string, amount: number): string {
  const t = title.toUpperCase();
  if (t.startsWith('PIX QR CODE')) return amount < 0 ? 'Pix enviado' : 'Pix recebido';
  if (t === 'PIX RECEBIDO') return 'Pix recebido';
  if (t === 'PIX ENVIADO') return 'Pix enviado';
  if (t.startsWith('RENTAB.INVEST')) return 'Rentabilidade invest fácil';
  if (t.startsWith('TARIFA')) return 'Tarifa bancária';
  if (t.startsWith('PAGTO ELETRONICO TRIBUTO')) return 'Pagamento de tributo';
  return title.trim();
}

/**
 * Parses the Bradesco Net Empresa "Extrato (Últimos Lançamentos)" in reading-order lines.
 * The PDF has the same last days twice (the main table and "Últimos Lançamentos"); repeated
 * lines (same date, document and amount) are kept once.
 */
export function parseBradescoStatementLines(lines: string[]): ParsedStatement {
  const result: ParsedStatement = {
    bank: 'bradesco',
    account: 'BRADESCO',
    holder: '',
    document: '',
    periodFrom: null,
    periodTo: null,
    finalBalanceCents: null,
    transactions: [],
    balanceErrors: [],
  };

  let currentDate: string | null = null;
  let previousBalance: number | null = null;
  let buffer: string[] = [];
  // Entries of earlier tables, counted: the PDF repeats its last days in a second table.
  const earlier = new Map<string, number>();
  const current = new Map<string, number>();
  let started = false;

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;

    if (!started) {
      const head = line.match(/^(.*?)\s*\|\s*CNPJ:\s*([\d./-]+)/);
      if (head) {
        result.holder = head[1].trim();
        result.document = head[2];
      }
      const total = line.match(new RegExp(String.raw`^\d{5}\s*\|\s*[\d-]+\s+(${MONEY})`));
      if (total) result.finalBalanceCents = parseBRL(total[1]);
    }

    if (STOP_RE.test(line)) break;

    let rest = line;
    const dated = line.match(DATE_RE);
    if (dated) {
      currentDate = `${dated[3]}-${dated[2]}-${dated[1]}`;
      rest = dated[4].trim();
      buffer = [];
    }

    const opening = rest.match(new RegExp(String.raw`^SALDO ANTERIOR\s+(${MONEY})$`));
    if (opening) {
      for (const [k, n] of current) earlier.set(k, (earlier.get(k) ?? 0) + n);
      current.clear();
      started = true;
      previousBalance = parseBRL(opening[1]);
      continue;
    }
    if (!started || !currentDate) continue;
    if (IGNORE_RE.test(rest)) {
      buffer = [];
      continue;
    }
    if (!rest) continue;

    const row = rest.match(ROW_RE);
    if (!row) {
      buffer.push(rest);
      continue;
    }

    const amount = parseBRL(row[3]);
    const balance = parseBRL(row[4]);
    const parts = [...buffer, ...(row[1] ? [row[1]] : [])];
    buffer = [];
    if (amount === null || balance === null || parts.length === 0) continue;

    const key = `${currentDate}|${row[2]}|${amount}`;
    const repeats = earlier.get(key) ?? 0;
    if (repeats > 0) {
      // Same line already read in a previous table: not a new entry, just keep the balance chain.
      earlier.set(key, repeats - 1);
      previousBalance = balance;
      continue;
    }
    current.set(key, (current.get(key) ?? 0) + 1);

    const [title, ...details] = parts;
    const detail = details.join(' ').trim();
    const type = canonicalType(title, amount);
    const index = result.transactions.length;

    if (previousBalance !== null && previousBalance + amount !== balance) {
      result.balanceErrors.push({ index, expected: previousBalance + amount, found: balance });
    }
    previousBalance = balance;

    result.transactions.push({
      date: currentDate,
      type,
      memo: detail,
      counterparty: /^(REM|DES):/i.test(detail) ? bradescoCounterparty(detail) : '',
      amountCents: amount,
      balanceCents: balance,
      index,
    } satisfies RawTransaction);
  }

  const dates = result.transactions.map((t) => t.date).sort();
  result.periodFrom = dates[0] ?? null;
  result.periodTo = dates.at(-1) ?? null;
  return result;
}
