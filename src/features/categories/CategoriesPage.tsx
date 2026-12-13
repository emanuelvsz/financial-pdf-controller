import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { EyeOff, FileSpreadsheet, Pencil, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { PageHeader } from '@/components/shared/page-header';
import { addCategory, mergeCategories, saveCategory } from '@/db/store';
import { categoriesFromBudget, type Category } from '@/lib/categories';
import { useCategories } from '@/lib/hooks';
import { normalize } from '@/lib/sheet-history';
import { cn } from '@/lib/utils';
import { openWorkbook } from '@/lib/xlsx-read';
import { BackupPanel } from './BackupPanel';

type Editing =
  | { type: 'category'; category: Category }
  | { type: 'subcategory'; category: Category; index: number }
  | { type: 'new' }
  | null;

const KIND_LABEL = { income: 'Receita', expense: 'Despesa' } as const;
const WARNING =
  'O nome deve ser idêntico ao da planilha.';

export function CategoriesPage() {
  const categories = useCategories();
  const [editing, setEditing] = useState<Editing>(null);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(true);
  const sheetInput = useRef<HTMLInputElement>(null);

  const groups = useMemo(() => [...new Set(categories.map((c) => c.group))], [categories]);
  const visible = useMemo(() => {
    const term = normalize(search);
    return categories.filter(
      (c) =>
        (showInactive || c.active) &&
        (!term || normalize(c.name).includes(term) || c.subcategories.some((s) => normalize(s.name).includes(term))),
    );
  }, [categories, search, showInactive]);

  async function syncSheet(file: File | undefined) {
    if (!file) return;
    try {
      const wb = openWorkbook(new Uint8Array(await file.arrayBuffer()));
      const added = await mergeCategories(categoriesFromBudget(wb.readSheet('ORÇAMENTO')));
      toast.success(added ? `${added} item(ns) novo(s) trazido(s) da planilha.` : 'Nada novo na planilha: já está tudo aqui.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui ler a planilha.');
    }
  }

  return (
    <>
      <PageHeader
        title="Categorias"
        description="Iguais às da planilha. Nada é excluído, só desativado."
        actions={
          <>
            <input ref={sheetInput} type="file" accept=".xlsm,.xlsx" hidden onChange={(e) => (void syncSheet(e.target.files?.[0]), (e.target.value = ''))} />
            <Button variant="outline" onClick={() => sheetInput.current?.click()}>
              <FileSpreadsheet />
              Sincronizar com a planilha
            </Button>
            <Button onClick={() => setEditing({ type: 'new' })}>
              <Plus />
              Nova categoria
            </Button>
          </>
        }
      />
      <BackupPanel />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input className="max-w-72" placeholder="Buscar categoria ou sub-categoria…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="text-muted-foreground flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          Mostrar desativadas
        </label>
        <span className="text-muted-foreground ml-auto text-sm">
          {categories.filter((c) => c.active).length} categorias · {categories.reduce((n, c) => n + c.subcategories.filter((s) => s.active).length, 0)} sub-categorias ativas
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {visible.map((c) => (
          <CategoryCard key={c.name} category={c} onEdit={(e) => setEditing(e)} />
        ))}
      </div>

      <EditDialog editing={editing} groups={groups} onClose={() => setEditing(null)} />
    </>
  );
}

function CategoryCard({ category: c, onEdit }: { category: Category; onEdit: (e: Editing) => void }) {
  const [adding, setAdding] = useState('');

  async function addSub() {
    const name = adding.trim();
    if (!name) return;
    if (c.subcategories.some((s) => normalize(s.name) === normalize(name))) {
      toast.error('Essa sub-categoria já existe.');
      return;
    }
    await saveCategory({ ...c, subcategories: [...c.subcategories, { name, active: true }] });
    setAdding('');
  }

  return (
    <Card className={cn('flex flex-col gap-3 p-4', !c.active && 'opacity-60')}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">“{c.name}”</h3>
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge variant={c.kind === 'income' ? 'success' : 'neutral'}>{KIND_LABEL[c.kind]}</Badge>
            <Badge>{c.group}</Badge>
            {!c.active && <Badge variant="warning">desativada</Badge>}
          </div>
        </div>
        <div className="flex shrink-0 gap-1">
          <Button variant="ghost" size="icon" title="Renomear / editar" onClick={() => onEdit({ type: 'category', category: c })}>
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            title={c.active ? 'Desativar' : 'Reativar'}
            onClick={() => void saveCategory({ ...c, active: !c.active })}
          >
            <EyeOff />
          </Button>
        </div>
      </div>
      <ul className="flex flex-wrap gap-1.5">
        {c.subcategories.map((s, i) => (
          <li key={s.name}>
            <span
              className={cn(
                'group inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs',
                s.active ? 'bg-card' : 'bg-muted text-muted-foreground line-through',
              )}
            >
              {s.name}
              <button title="Renomear" className="text-muted-foreground hover:text-foreground" onClick={() => onEdit({ type: 'subcategory', category: c, index: i })}>
                <Pencil className="size-3" />
              </button>
              <button
                title={s.active ? 'Desativar' : 'Reativar'}
                className="text-muted-foreground hover:text-foreground"
                onClick={() =>
                  void saveCategory({ ...c, subcategories: c.subcategories.map((x, j) => (j === i ? { ...x, active: !x.active } : x)) })
                }
              >
                <EyeOff className="size-3" />
              </button>
            </span>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void addSub();
        }}
      >
        <Input className="h-8" placeholder="Nova sub-categoria…" value={adding} onChange={(e) => setAdding(e.target.value)} />
        <Button type="submit" variant="outline" size="sm" disabled={!adding.trim()}>
          Adicionar
        </Button>
      </form>
    </Card>
  );
}

function EditDialog({ editing, groups, onClose }: { editing: Editing; groups: string[]; onClose: () => void }) {
  return (
    <Dialog open={editing !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>{editing && <EditForm key={JSON.stringify(editing)} editing={editing} groups={groups} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ editing, groups, onClose }: { editing: NonNullable<Editing>; groups: string[]; onClose: () => void }) {
  const categories = useCategories();
  const initial =
    editing.type === 'category' ? editing.category.name : editing.type === 'subcategory' ? editing.category.subcategories[editing.index].name : '';
  const [name, setName] = useState(initial);
  const [group, setGroup] = useState(editing.type === 'category' ? editing.category.group : (groups[0] ?? 'DESPESAS VARIÁVEIS'));
  const [kind, setKind] = useState<Category['kind']>(editing.type === 'category' ? editing.category.kind : 'expense');
  // Names are compared as typed: trailing spaces matter in the sheet ("Operacional "), so no trim for existing names.
  const clean = editing.type === 'category' && initial === editing.category.name && name === initial ? name : name.trim();

  async function submit() {
    if (!clean) return;
    const taken = categories.some((c) => normalize(c.name) === normalize(clean) && c.name !== initial);
    if (editing.type !== 'subcategory' && taken) return void toast.error('Já existe uma categoria com esse nome.');
    if (editing.type === 'new') await addCategory(clean, group, kind);
    else if (editing.type === 'category') await saveCategory({ ...editing.category, name: clean, group, kind }, editing.category.name);
    else {
      const c = editing.category;
      if (c.subcategories.some((s, i) => i !== editing.index && normalize(s.name) === normalize(clean))) {
        return void toast.error('Essa sub-categoria já existe.');
      }
      await saveCategory({ ...c, subcategories: c.subcategories.map((s, i) => (i === editing.index ? { ...s, name: clean } : s)) });
    }
    onClose();
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <DialogTitle>{editing.type === 'new' ? 'Nova categoria' : editing.type === 'category' ? 'Editar categoria' : 'Renomear sub-categoria'}</DialogTitle>
      <DialogDescription>{WARNING}</DialogDescription>
      <Field label="Nome" htmlFor="cat-name">
        <Input id="cat-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {editing.type !== 'subcategory' && (
        <>
          <Field label="Grupo do orçamento" htmlFor="cat-group">
            <Input id="cat-group" list="groups" value={group} onChange={(e) => setGroup(e.target.value)} />
            <datalist id="groups">
              {groups.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </Field>
          <Field label="Tipo" htmlFor="cat-kind">
            <Select id="cat-kind" value={kind} onChange={(e) => setKind(e.target.value as Category['kind'])}>
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </Select>
          </Field>
        </>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!clean}>
          Salvar
        </Button>
      </div>
    </form>
  );
}
