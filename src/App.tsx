import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { FileUp, History, ListChecks, Tags, Wallet } from 'lucide-react';
import { ensureSeeded } from '@/db/db';
import { initBackup } from '@/db/backup';
import { cn } from '@/lib/utils';
import { ImportPage } from '@/features/import/ImportPage';
import { CategoriesPage } from '@/features/categories/CategoriesPage';
import { RulesPage } from '@/features/rules/RulesPage';
import { HistoryPage } from '@/features/history/HistoryPage';

const PAGES = [
  { id: 'import', label: 'Importar extrato', icon: FileUp },
  { id: 'categories', label: 'Categorias', icon: Tags },
  { id: 'rules', label: 'Regras', icon: ListChecks },
  { id: 'history', label: 'Histórico', icon: History },
] as const;
type PageId = (typeof PAGES)[number]['id'];

const fromHash = (): PageId => PAGES.find((p) => p.id === location.hash.slice(1))?.id ?? 'import';

export function App() {
  const [page, setPage] = useState<PageId>(fromHash);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void ensureSeeded().then(initBackup).then(() => setReady(true));
    const onHash = () => setPage(fromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  return (
    <div className="flex min-h-screen">
      <aside className="bg-card hidden w-60 shrink-0 flex-col border-r md:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="bg-primary text-primary-foreground grid size-9 place-items-center rounded-lg">
            <Wallet className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Controle Financeiro</p>
            <p className="text-muted-foreground text-xs">Lira Locações</p>
          </div>
        </div>
        <nav className="flex flex-col gap-1 px-3">
          {PAGES.map(({ id, label, icon: Icon }) => (
            <a
              key={id}
              href={`#${id}`}
              className={cn(
                'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium',
                page === id ? 'bg-primary-soft text-accent-foreground' : 'text-muted-foreground hover:bg-muted',
              )}
            >
              <Icon className="size-4" />
              {label}
            </a>
          ))}
        </nav>
        <p className="text-muted-foreground mt-auto px-5 py-4 text-xs">
          Dados só neste navegador.
        </p>
      </aside>
      <div className="min-w-0 flex-1">
        <nav className="bg-card flex gap-1 overflow-x-auto border-b px-3 py-2 md:hidden">
          {PAGES.map(({ id, label }) => (
            <a
              key={id}
              href={`#${id}`}
              className={cn(
                'rounded-md px-3 py-1.5 text-sm whitespace-nowrap',
                page === id ? 'bg-primary-soft text-accent-foreground font-medium' : 'text-muted-foreground',
              )}
            >
              {label}
            </a>
          ))}
        </nav>
        <main className="mx-auto max-w-[1180px] p-5 md:p-8">
          {!ready ? null : page === 'import' ? (
            <ImportPage />
          ) : page === 'categories' ? (
            <CategoriesPage />
          ) : page === 'rules' ? (
            <RulesPage />
          ) : (
            <HistoryPage />
          )}
        </main>
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
}
