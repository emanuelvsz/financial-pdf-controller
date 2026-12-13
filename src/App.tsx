import { useEffect, useState } from 'react';
import { Toaster } from 'sonner';
import { FileUp, History, ListChecks, Tags } from 'lucide-react';
import { ensureSeeded } from '@/db/db';
import { initBackup } from '@/db/backup';
import { cn } from '@/lib/utils';
import { useTheme } from '@/lib/theme';
import { ThemeSwitch } from '@/components/shared/theme-switch';
import { ImportPage } from '@/features/import/ImportPage';
import { CategoriesPage } from '@/features/categories/CategoriesPage';
import { RulesPage } from '@/features/rules/RulesPage';
import { HistoryPage } from '@/features/history/HistoryPage';

const SECTIONS = [
  {
    title: 'Operação',
    items: [
      { id: 'import', label: 'Importar extrato', icon: FileUp },
      { id: 'history', label: 'Histórico', icon: History },
    ],
  },
  {
    title: 'Cadastros',
    items: [
      { id: 'categories', label: 'Categorias', icon: Tags },
      { id: 'rules', label: 'Regras', icon: ListChecks },
    ],
  },
] as const;
const PAGES: readonly { id: string; label: string }[] = SECTIONS.flatMap((s) => [...s.items]);
type PageId = (typeof SECTIONS)[number]['items'][number]['id'];

const fromHash = (): PageId => (PAGES.find((p) => p.id === location.hash.slice(1))?.id as PageId | undefined) ?? 'import';

export function App() {
  const [theme] = useTheme();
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
        <div className="flex flex-col items-center px-5 pt-4 pb-5 text-center">
          <img src="/logo.svg" alt="Lira Locações" className="w-28 rounded-lg dark:bg-white dark:p-1.5" />
          <p className="text-muted-foreground mt-2 text-xs font-medium">Controle Financeiro</p>
        </div>
        <nav className="flex flex-col gap-5 px-3">
          {SECTIONS.map((section) => (
            <div key={section.title} className="flex flex-col gap-1">
              <p className="text-muted-foreground px-3 pb-1 text-[11px] font-semibold tracking-wide uppercase">{section.title}</p>
              {section.items.map(({ id, label, icon: Icon }) => (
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
            </div>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3 px-5 py-4">
          <ThemeSwitch className="self-start" />
          <p className="text-muted-foreground text-xs">Dados só neste navegador.</p>
        </div>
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
          <ThemeSwitch className="ml-auto shrink-0" />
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
      <Toaster position="bottom-right" theme={theme} />
    </div>
  );
}
