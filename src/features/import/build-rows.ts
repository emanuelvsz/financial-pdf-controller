import { classify, type ClassifyContext, type PreviewRow } from '@/lib/classify';
import type { ParsedStatement } from '@/lib/parsers/inter-statement';
import { findDuplicates, type SheetEntry } from '@/lib/sheet-history';

export type EditableRow = PreviewRow & {
  /** The user changed this row by hand: re-applying rules must not overwrite it. */
  edited: boolean;
};

/**
 * Classifies every statement line. Rows the user already edited (in `previous`) are kept as they
 * are; everything else follows the current rules. Duplicates are recomputed against the sheet.
 */
export function buildRows(
  statement: ParsedStatement,
  ctx: ClassifyContext,
  sheet: SheetEntry[],
  previous: EditableRow[] = [],
): EditableRow[] {
  const prevById = new Map(previous.map((r) => [r.id, r]));
  const fresh = statement.transactions.map((t) => {
    const prev = prevById.get(`${t.date}-${t.index}`);
    if (prev?.edited) return prev;
    return { ...classify(t, ctx), selected: true, duplicate: false, edited: false } as EditableRow;
  });
  const dups = findDuplicates(fresh, sheet);
  return fresh.map((r) => {
    const duplicate = dups.has(r);
    // Duplicates start unchecked; if the user re-checked one by hand, keep that choice.
    const selected = r.edited ? r.selected : !duplicate;
    return { ...r, duplicate, selected };
  });
}
