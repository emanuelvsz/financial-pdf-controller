import { db, getMeta, setMeta } from '@/db/db';
import type { Category } from '@/lib/categories';
import type { Rule } from '@/lib/classify';

export type Snapshot = {
  app: 'financial-pdf-controller';
  version: 1;
  exportedAt: string;
  categories: Category[];
  rules: Rule[];
  accounts: string[];
};

export async function buildSnapshot(): Promise<Snapshot> {
  return {
    app: 'financial-pdf-controller',
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: await db.categories.orderBy('position').toArray(),
    rules: await db.rules.toArray(),
    accounts: (await getMeta<string[]>('accounts')) ?? [],
  };
}

export function parseSnapshot(text: string): Snapshot {
  const data = JSON.parse(text) as Partial<Snapshot>;
  if (data.app !== 'financial-pdf-controller' || !Array.isArray(data.categories) || !Array.isArray(data.rules)) {
    throw new Error('Arquivo de backup inválido.');
  }
  return { ...(data as Snapshot), accounts: data.accounts ?? [] };
}

export async function restoreSnapshot(s: Snapshot) {
  await db.transaction('rw', db.categories, db.rules, db.meta, async () => {
    await db.categories.clear();
    await db.rules.clear();
    await db.categories.bulkPut(s.categories);
    await db.rules.bulkPut(s.rules);
    if (s.accounts.length) await setMeta('accounts', s.accounts);
  });
}

// --- File System Access API (Chrome/Edge): keeps a JSON file in sync with the database ---------

type FileHandle = {
  name: string;
  createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
  queryPermission(d: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(d: { mode: 'readwrite' }): Promise<PermissionState>;
};
type Picker = {
  showSaveFilePicker?: (o: unknown) => Promise<FileHandle>;
  showOpenFilePicker?: (o: unknown) => Promise<FileHandle[]>;
};
const picker = () => window as unknown as Picker;
const FILE_TYPES = [{ description: 'Backup JSON', accept: { 'application/json': ['.json'] } }];

export const backupSupported = () => typeof picker().showSaveFilePicker === 'function';

export type BackupStatus = {
  fileName: string | null;
  state: 'none' | 'ok' | 'needs-permission' | 'error';
  lastWrite: string | null;
  error?: string;
};
let status: BackupStatus = { fileName: null, state: 'none', lastWrite: null };
const listeners = new Set<() => void>();
const setStatus = (s: Partial<BackupStatus>) => {
  status = { ...status, ...s };
  listeners.forEach((l) => l());
};
export const subscribeBackup = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
export const getBackupStatus = () => status;

async function handle() {
  return getMeta<FileHandle>('backupHandle');
}

/** Called once at startup: reads the stored handle and reports whether we may still write to it. */
export async function initBackup() {
  const h = await handle();
  if (!h) return;
  const perm = await h.queryPermission({ mode: 'readwrite' }).catch(() => 'denied' as const);
  setStatus({ fileName: h.name, state: perm === 'granted' ? 'ok' : 'needs-permission' });
}

export async function chooseBackupFile() {
  const h = await picker().showSaveFilePicker!({ suggestedName: 'categorias-financeiro.json', types: FILE_TYPES });
  await setMeta('backupHandle', h);
  setStatus({ fileName: h.name, state: 'ok', error: undefined });
  await writeBackup();
}

export async function reauthorizeBackup() {
  const h = await handle();
  if (!h) return;
  const perm = await h.requestPermission({ mode: 'readwrite' });
  setStatus({ state: perm === 'granted' ? 'ok' : 'needs-permission' });
  if (perm === 'granted') await writeBackup();
}

export async function writeBackup() {
  const h = await handle();
  if (!h) return;
  try {
    if ((await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
      setStatus({ state: 'needs-permission' });
      return;
    }
    const w = await h.createWritable();
    await w.write(JSON.stringify(await buildSnapshot(), null, 2));
    await w.close();
    setStatus({ state: 'ok', lastWrite: new Date().toISOString(), error: undefined });
  } catch (e) {
    setStatus({ state: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Every write to categories/rules calls this: debounced rewrite of the backup file. */
export function scheduleBackup() {
  clearTimeout(timer);
  timer = setTimeout(() => void writeBackup(), 800);
}

/** Restore from a file picked by the user (with the picker, or an <input type=file> text). */
export async function openBackupFile(): Promise<Snapshot> {
  const [h] = await picker().showOpenFilePicker!({ types: FILE_TYPES });
  const snap = parseSnapshot(await (await h.getFile()).text());
  await setMeta('backupHandle', h);
  setStatus({ fileName: h.name });
  void initBackup();
  return snap;
}

export function downloadSnapshot(s: Snapshot) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'categorias-financeiro.json';
  a.click();
  URL.revokeObjectURL(url);
}
