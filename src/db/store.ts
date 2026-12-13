import { db, setMeta } from '@/db/db';
import { scheduleBackup } from '@/db/backup';
import type { Category } from '@/lib/categories';
import type { Rule } from '@/lib/classify';

/** All mutations go through here so the backup file is always rewritten. */

export async function saveCategory(cat: Category, previousName?: string) {
  await db.transaction('rw', db.categories, async () => {
    if (previousName && previousName !== cat.name) await db.categories.delete(previousName);
    await db.categories.put(cat);
  });
  scheduleBackup();
}

export async function addCategory(name: string, group: string, kind: Category['kind']) {
  const position = (await db.categories.count()) + 1;
  await saveCategory({ name, group, kind, active: true, position, subcategories: [] });
}

/** Adds categories/sub-categories that exist in `incoming` but not here (never removes). */
export async function mergeCategories(incoming: Category[]) {
  let added = 0;
  await db.transaction('rw', db.categories, async () => {
    for (const inc of incoming) {
      const cur = await db.categories.get(inc.name);
      if (!cur) {
        await db.categories.put({ ...inc, position: (await db.categories.count()) + 1 });
        added += 1 + inc.subcategories.length;
        continue;
      }
      const known = new Set(cur.subcategories.map((s) => s.name));
      const extra = inc.subcategories.filter((s) => !known.has(s.name));
      if (extra.length) {
        await db.categories.put({ ...cur, subcategories: [...cur.subcategories, ...extra] });
        added += extra.length;
      }
    }
  });
  scheduleBackup();
  return added;
}

export async function saveRule(rule: Rule) {
  await db.rules.put(rule);
  scheduleBackup();
}
export async function deleteRule(id: string) {
  await db.rules.delete(id);
  scheduleBackup();
}
export async function saveAccounts(accounts: string[]) {
  await setMeta('accounts', accounts);
  scheduleBackup();
}
