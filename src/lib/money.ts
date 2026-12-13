/** Money is always integer cents. Format only at the edge (UI / export). */

/** Parses "-R$ 1.234,56", "R$ 74,14", "1.234,56" or "-12,5" to cents. Returns null if invalid. */
export function parseBRL(text: string): number | null {
  const m = text.trim().match(/^(-)?\s*(?:R\$)?\s*(-)?\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?$/);
  if (!m) return null;
  const negative = Boolean(m[1] || m[2]);
  const int = Number(m[3].replace(/\./g, ''));
  const frac = m[4] ? Number(m[4].padEnd(2, '0')) : 0;
  const cents = int * 100 + frac;
  return negative ? -cents : cents;
}

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "1234,56" (no thousands separator), as the spreadsheet expects when pasted. */
export function formatSheetNumber(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}
