import { parseBRL } from '@/lib/money';

export type RawTransaction = {
  /** ISO date, yyyy-mm-dd. */
  date: string;
  /** Statement type: "Pix enviado", "Pix recebido", "Imposto IOF Adicional"... */
  type: string;
  /** Text inside the quotes (counterparty / memo); empty for fees and taxes. */
  memo: string;
  /** Counterparty name without the "Cp :<ispb>-" prefix. */
  counterparty: string;
  /** Signed cents: negative = money out. */
  amountCents: number;
  /** Account balance after this transaction, as printed by the bank. */
  balanceCents: number;
  /** Position within the statement (stable id inside one import). */
  index: number;
};

export type Bank = 'inter' | 'bradesco';

export type ParsedStatement = {
  bank: Bank;
  /** Name of the account/card in the spreadsheet's CONTA/CARTÃO column. */
  account: string;
  holder: string;
  document: string;
  periodFrom: string | null;
  periodTo: string | null;
  finalBalanceCents: number | null;
  transactions: RawTransaction[];
  /** Lines where previous balance + amount != printed balance (parse problems). */
  balanceErrors: { index: number; expected: number; found: number }[];
};

const MONTHS: Record<string, number> = {
  janeiro: 1, fevereiro: 2, março: 3, marco: 3, abril: 4, maio: 5, junho: 6,
  julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12,
};

const MONEY = String.raw`-?R\$\s?[\d.]+,\d{2}`;
const DAY_RE = new RegExp(String.raw`^(\d{1,2}) de ([A-Za-zçÇ]+) de (\d{4}) Saldo do dia:\s*(${MONEY})`);
const ROW_RE = new RegExp(String.raw`^(.*?)\s+(${MONEY})\s+(${MONEY})$`);
const PERIOD_RE = /Per[ií]odo:\s*(\d{2})\/(\d{2})\/(\d{4}) a (\d{2})\/(\d{2})\/(\d{4})/;
const TOTAL_RE = new RegExp(String.raw`^Saldo total(?:\s+(${MONEY}))?(?:\s|$)`);
const ONLY_MONEY_RE = new RegExp(String.raw`^(${MONEY})(?:\s|$)`);

const pad = (n: number) => String(n).padStart(2, '0');

/** "Cp :00360305-Adriano Anselmo da Paz" -> "Adriano Anselmo da Paz" */
export function counterpartyOf(memo: string): string {
  const cp = memo.match(/^Cp\s*:\s*\d+-(.*)$/i);
  if (cp) return cp[1].trim();
  // "00019 36036226 THEOFANES SILVA" (bank + account + name) and similar.
  const plain = memo.match(/^\d{3,5}\s+\d+\s+(.*)$/);
  if (plain) return plain[1].replace(/\s+\d{3,4}$/, '').trim();
  return memo.trim();
}

/**
 * Parses the text lines (already grouped by visual row) of an Inter statement.
 * Pure function: no pdf.js here, so it is easy to test.
 */
export function parseInterStatementLines(lines: string[]): ParsedStatement {
  const result: ParsedStatement = {
    bank: 'inter',
    account: 'BANCO INTER P.J.',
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
  let expectTotal = false;

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line) continue;

    const period = line.match(PERIOD_RE);
    if (period) {
      result.periodFrom = `${period[3]}-${period[2]}-${period[1]}`;
      result.periodTo = `${period[6]}-${period[5]}-${period[4]}`;
      continue;
    }
    const doc = line.match(/CPF\/CNPJ:\s*([\d./-]+)/);
    if (doc) {
      result.document = doc[1];
      continue;
    }
    const total = line.match(TOTAL_RE);
    if (total) {
      if (total[1]) result.finalBalanceCents = parseBRL(total[1]);
      else expectTotal = true; // the value is printed on the next row
      continue;
    }
    if (expectTotal) {
      expectTotal = false;
      const value = line.match(ONLY_MONEY_RE);
      if (value) {
        result.finalBalanceCents = parseBRL(value[1]);
        continue;
      }
    }

    const day = line.match(DAY_RE);
    if (day) {
      const month = MONTHS[day[2].toLowerCase()];
      if (!month) throw new Error(`Mês desconhecido no extrato: ${day[2]}`);
      currentDate = `${day[3]}-${pad(month)}-${pad(Number(day[1]))}`;
      continue;
    }

    if (!currentDate) {
      if (!result.holder && /LTDA|ME$|EIRELI|S\.?A\.?$/i.test(line)) result.holder = line;
      continue;
    }

    const row = line.match(ROW_RE);
    if (!row) continue;
    const amount = parseBRL(row[2]);
    const balance = parseBRL(row[3]);
    if (amount === null || balance === null) continue;

    const head = row[1].trim();
    const quoted = head.match(/^(.*?):\s*"(.*)"$/);
    const type = quoted ? quoted[1].trim() : head;
    const memo = quoted ? quoted[2].trim() : '';
    const index = result.transactions.length;

    if (previousBalance !== null && previousBalance + amount !== balance) {
      result.balanceErrors.push({ index, expected: previousBalance + amount, found: balance });
    }
    previousBalance = balance;

    result.transactions.push({
      date: currentDate,
      type,
      memo,
      counterparty: counterpartyOf(memo),
      amountCents: amount,
      balanceCents: balance,
      index,
    });
  }
  return result;
}
