import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta, type SheetSnapshot } from '@/db/db';
import type { Category } from '@/lib/categories';
import type { Rule } from '@/lib/classify';

export const useCategories = (): Category[] =>
  useLiveQuery(() => db.categories.orderBy('position').toArray(), [], [] as Category[]);

export const useRules = (): Rule[] => useLiveQuery(() => db.rules.toArray(), [], [] as Rule[]);

export const useAccounts = (): string[] =>
  useLiveQuery(async () => (await getMeta<string[]>('accounts')) ?? [], [], [] as string[]);

export const useSheetSnapshot = (): SheetSnapshot | undefined =>
  useLiveQuery(() => getMeta<SheetSnapshot>('sheet'), [], undefined);
