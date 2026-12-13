import type { Bank, RawTransaction } from '@/lib/parsers/inter-statement';
import { normalize, suggestFromHistory, type SheetEntry } from '@/lib/sheet-history';

export type EntryKind = 'expense' | 'income' | 'transfer' | 'ignore';

export type Rule = {
  id: string;
  name: string;
  enabled?: boolean;
  /** Only for statements of this bank (empty = any). */
  bank?: Bank;
  /** Substring (normalized: no accents, upper case) searched in memo + type. Empty = any. */
  text: string;
  /** Optional: only for these statement types ("Pix enviado"...). */
  types?: string[];
  kind: EntryKind;
  /** May use {NAME} (counterparty, upper case). */
  description?: string;
  category?: string;
  subcategory?: string;
  /** Other account of a transfer. */
  counterAccount?: string;
};

export type PreviewRow = {
  id: string;
  date: string;
  description: string;
  account: string;
  /** Signed cents on `account`. */
  cents: number;
  kind: EntryKind;
  category: string;
  subcategory: string;
  counterAccount: string;
  selected: boolean;
  duplicate: boolean;
  /** Where the suggestion came from, to show in the UI. */
  source: 'rule' | 'history' | 'default';
  ruleName?: string;
  raw: RawTransaction;
};

export const MAIN_ACCOUNT = 'BANCO INTER P.J.';

/**
 * Accounts that have their own statement import. A transfer between them is posted only on the
 * side of the statement being imported: the other leg comes with the other bank's statement,
 * so it is never entered twice.
 */
const IMPORTED_ACCOUNTS = new Set(['BANCO INTER P.J.', 'BRADESCO']);

/** Bank ISPB (the number after "Cp :") -> account of the company that is likely on the other side. */
const SELF_ACCOUNT_BY_ISPB: Record<string, string> = {
  '60746948': 'BRADESCO',
  '07237373': 'BANCO NORD. 03 (89725-0)',
};

const upper = (s: string) => s.toLocaleUpperCase('pt-BR');

export function defaultDescription(t: RawTransaction): string {
  const name = upper(t.counterparty);
  switch (t.type) {
    case 'Pix enviado':
      return `PIX ENVIADO PARA ${name}`;
    case 'Pix recebido':
      return `PIX RECEBIDO DE ${name}`;
    case 'Credito domicilio cartao':
      return 'CARTAO DEBITO INTER PAG';
    case 'Rentabilidade invest fácil':
      return 'RENDIMENTO INVEST FACIL';
    case 'Tarifa bancária':
      return upper(`TARIFA BANCARIA${t.memo ? ` - ${t.memo}` : ''}`);
    case 'Pagamento de tributo':
      return upper(`PAGTO ELETRONICO TRIBUTO${t.memo ? ` - ${t.memo.replace(/^INTERNET\s*-*\s*/i, '')}` : ''}`);
    case 'Pagamento efetuado':
    case 'Pagamento de Titulo':
      return upper(t.memo || t.type);
    default:
      return upper(t.type);
  }
}

function ruleMatches(rule: Rule, t: RawTransaction, bank: Bank): boolean {
  if (rule.enabled === false) return false;
  if (rule.bank && rule.bank !== bank) return false;
  if (rule.types?.length && !rule.types.includes(t.type)) return false;
  const needle = normalize(rule.text);
  if (!needle) return true;
  return normalize(`${t.memo} ${t.type}`).includes(needle);
}

export type ClassifyContext = {
  /** Account of the statement being imported (default: Inter PJ). */
  account?: string;
  bank?: Bank;
  rules: Rule[];
  history: SheetEntry[];
  /** Category names that exist (active), so a suggestion never writes a name the sheet doesn't know. */
  validCategories?: Set<string>;
};

export function classify(t: RawTransaction, ctx: ClassifyContext): Omit<PreviewRow, 'selected' | 'duplicate'> {
  const account = ctx.account ?? MAIN_ACCOUNT;
  const bank = ctx.bank ?? 'inter';
  const noOwnLeg = (a: string) => (a && a !== account && !IMPORTED_ACCOUNTS.has(a) ? a : '');
  const base = {
    id: `${t.date}-${t.index}`,
    date: t.date,
    account,
    cents: t.amountCents,
    raw: t,
  };
  const isOut = t.amountCents < 0;
  const ispb = t.memo.match(/^Cp\s*:\s*(\d+)-/)?.[1] ?? '';
  const isSelf = /LIRA LOCACOES/i.test(normalize(t.counterparty));

  // Specific rules (those with text) win over generic ones (empty text), in list order.
  const ordered = [...ctx.rules].sort((a, b) => Number(!a.text) - Number(!b.text));
  const rule = ordered.find((r) => ruleMatches(r, t, bank));
  // A generic Pix-received rule must not swallow transfers from the company itself.
  if (rule && !(rule.kind === 'income' && !rule.text && isSelf)) {
    const known = (name?: string) => !name || !ctx.validCategories || ctx.validCategories.has(name);
    const ok = known(rule.category);
    return {
      ...base,
      kind: rule.kind,
      description: (rule.description?.trim() || defaultDescription(t)).replace('{NAME}', upper(t.counterparty)),
      category: ok ? (rule.category ?? '') : '',
      subcategory: ok ? (rule.subcategory ?? '') : '',
      counterAccount: noOwnLeg(rule.counterAccount ?? (rule.kind === 'transfer' ? (SELF_ACCOUNT_BY_ISPB[ispb] ?? '') : '')),
      source: 'rule',
      ruleName: rule.name,
    };
  }

  if (isSelf) {
    return {
      ...base,
      kind: 'transfer',
      description: bank === 'inter' ? defaultDescription(t) : 'REPASSE ENTRE CONTAS',
      category: '',
      subcategory: '',
      counterAccount: noOwnLeg(SELF_ACCOUNT_BY_ISPB[ispb] ?? ''),
      source: 'default',
    };
  }

  const hist = suggestFromHistory(t.counterparty, ctx.history, account, isOut);
  if (hist) {
    return {
      ...base,
      kind: isOut ? 'expense' : 'income',
      description: defaultDescription(t),
      category: hist.category,
      subcategory: hist.subcategory,
      counterAccount: '',
      source: 'history',
    };
  }

  return {
    ...base,
    kind: isOut ? 'expense' : 'income',
    description: defaultDescription(t),
    category: '',
    subcategory: '',
    counterAccount: '',
    source: 'default',
  };
}
