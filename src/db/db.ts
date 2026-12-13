import Dexie, { type Table } from 'dexie';
import type { Category } from '@/lib/categories';
import type { Rule } from '@/lib/classify';
import type { SheetEntry } from '@/lib/sheet-history';
import categoriesSeed from '@/data/categories.seed.json';
import rulesSeed from '@/data/rules.seed.json';
import accountsSeed from '@/data/accounts.seed.json';

export type ImportRecord = {
  id?: number;
  createdAt: string;
  fileName: string;
  /** Account of the statement (CONTA/CARTÃO in the sheet). */
  account?: string;
  /** SHA-256 of the PDF: the same file imported twice is detected. */
  fileHash: string;
  periodFrom: string | null;
  periodTo: string | null;
  lines: number;
  incomeCents: number;
  expenseCents: number;
};

export type SheetSnapshot = { loadedAt: string; fileName: string; entries: SheetEntry[] };

type Meta = { key: string; value: unknown };

class AppDb extends Dexie {
  categories!: Table<Category, string>;
  rules!: Table<Rule, string>;
  imports!: Table<ImportRecord, number>;
  meta!: Table<Meta, string>;

  constructor() {
    super('financial-pdf-controller');
    this.version(1).stores({
      categories: 'name, position',
      rules: 'id',
      imports: '++id, fileHash, createdAt',
      meta: 'key',
    });
  }
}

export const db = new AppDb();

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

/** First run: fills categories, rules and accounts from the seed files committed in the repo. */
export async function ensureSeeded() {
  await db.transaction('rw', db.categories, db.rules, db.meta, async () => {
    if ((await db.categories.count()) === 0) await db.categories.bulkPut(categoriesSeed as Category[]);
    if ((await db.rules.count()) === 0) await db.rules.bulkPut(rulesSeed as Rule[]);
    if (!(await db.meta.get('accounts'))) await db.meta.put({ key: 'accounts', value: accountsSeed });
  });
  // Asks the browser not to evict our data under storage pressure (best effort).
  await navigator.storage?.persist?.().catch(() => false);
}
