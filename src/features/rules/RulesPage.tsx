import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/input';
import { Table, Td, Th, Thead } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { deleteRule, saveRule } from '@/db/store';
import { MAIN_ACCOUNT, type EntryKind, type Rule } from '@/lib/classify';
import { useAccounts, useCategories, useRules } from '@/lib/hooks';
import { CategorySelect, SubcategorySelect } from '@/features/import/CategorySelect';

const TYPES = [
  'Pix enviado',
  'Pix recebido',
  'Pagamento efetuado',
  'Pagamento de Titulo',
  'Credito domicilio cartao',
  'Imposto IOF Adicional',
  'Imposto Cheque especial',
  'Juros Limite credito P. juridica',
];
const ALL = '__all';
const TRANSFERS = 'Transferências';
const NONE = 'Sem categoria';
const groupOf = (r: Rule) => (r.kind === 'transfer' ? TRANSFERS : r.kind === 'ignore' ? NONE : r.category || NONE);

const KIND_LABEL: Record<EntryKind, string> = { expense: 'Despesa', income: 'Receita', transfer: 'Transferência', ignore: 'Ignorar' };

export function RulesPage() {
  const rules = useRules();
  const [editing, setEditing] = useState<Rule | 'new' | null>(null);
  const [tab, setTab] = useState(ALL);
  const sorted = useMemo(() => [...rules].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [rules]);

  const tabs = useMemo(() => {
    const count = new Map<string, number>();
    for (const r of sorted) count.set(groupOf(r), (count.get(groupOf(r)) ?? 0) + 1);
    const names = [...count.keys()].filter((k) => k !== TRANSFERS && k !== NONE).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const extra = [TRANSFERS, NONE].filter((k) => count.has(k));
    return [ALL, ...names, ...extra].map((k) => ({ key: k, n: k === ALL ? sorted.length : (count.get(k) ?? 0) }));
  }, [sorted]);
  const current = tabs.some((t) => t.key === tab) ? tab : ALL;
  const shown = current === ALL ? sorted : sorted.filter((r) => groupOf(r) === current);

  return (
    <>
      <PageHeader
        title="Regras de classificação"
        description="Como cada lançamento do extrato vira uma linha da planilha."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus />
            Nova regra
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium',
              current === t.key ? 'border-primary bg-primary-soft text-accent-foreground' : 'bg-card text-muted-foreground hover:bg-muted',
            )}
          >
            {t.key === ALL ? 'Todas' : t.key.trim()} <span className="tabular-nums">({t.n})</span>
          </button>
        ))}
      </div>
      <Card className="overflow-hidden">
        {sorted.length === 0 ? (
          <EmptyState icon={ListChecks} title="Nenhuma regra" description="Crie uma regra ou corrija um lançamento na tela de importação." />
        ) : (
          <Table>
            <Thead>
              <tr>
                <Th className="w-16">Ativa</Th>
                <Th>Regra</Th>
                <Th>Quando contém</Th>
                <Th>Resultado</Th>
                <Th className="w-24" />
              </tr>
            </Thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b last:border-0">
                  <Td>
                    <input
                      type="checkbox"
                      aria-label="Ativa"
                      checked={r.enabled !== false}
                      onChange={(e) => void saveRule({ ...r, enabled: e.target.checked })}
                    />
                  </Td>
                  <Td className="font-medium">{r.name}</Td>
                  <Td>
                    <span className="font-mono text-xs">{r.text || '(qualquer)'}</span>
                    {r.types?.length ? <div className="text-muted-foreground mt-0.5 text-xs">{r.types.join(', ')}</div> : null}
                  </Td>
                  <Td>
                    <Badge variant={r.kind === 'income' ? 'success' : r.kind === 'expense' ? 'neutral' : 'info'}>{KIND_LABEL[r.kind]}</Badge>
                    <div className="mt-1 text-sm">{r.description}</div>
                    <div className="text-muted-foreground text-xs">
                      {r.kind === 'transfer' ? (r.counterAccount ? `↔ ${r.counterAccount}` : 'sem conta definida') : r.category ? `${r.category} / ${r.subcategory ?? '—'}` : 'sem categoria'}
                    </div>
                  </Td>
                  <Td>
                    <Button variant="ghost" size="icon" title="Editar" onClick={() => setEditing(r)}>
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="Excluir"
                      onClick={() => confirm(`Excluir a regra “${r.name}”?`) && void deleteRule(r.id)}
                    >
                      <Trash2 />
                    </Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          {editing && <RuleForm key={editing === 'new' ? 'new' : editing.id} rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function RuleForm({ rule, onClose }: { rule: Rule | null; onClose: () => void }) {
  const categories = useCategories();
  const accounts = useAccounts().filter((a) => a !== MAIN_ACCOUNT);
  const [form, setForm] = useState<Rule>(
    rule ?? { id: `rule-${Date.now()}`, name: '', text: '', kind: 'expense', description: '', types: [] },
  );
  const set = (patch: Partial<Rule>) => setForm((f) => ({ ...f, ...patch }));
  const toggleType = (t: string) =>
    set({ types: form.types?.includes(t) ? form.types.filter((x) => x !== t) : [...(form.types ?? []), t] });

  async function submit() {
    if (!form.name.trim()) return void toast.error('Dê um nome para a regra.');
    await saveRule({
      ...form,
      name: form.name.trim(),
      category: form.kind === 'transfer' || form.kind === 'ignore' ? undefined : form.category || undefined,
      subcategory: form.kind === 'transfer' || form.kind === 'ignore' ? undefined : form.subcategory || undefined,
      counterAccount: form.kind === 'transfer' ? form.counterAccount || undefined : undefined,
    });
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
      <DialogTitle>{rule ? 'Editar regra' : 'Nova regra'}</DialogTitle>
      <DialogDescription>
        Procura o texto no favorecido/descrição do extrato. Vazio = todos os tipos marcados.
      </DialogDescription>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome da regra" htmlFor="r-name">
          <Input id="r-name" autoFocus value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Quando contém" htmlFor="r-text">
          <Input id="r-text" value={form.text} onChange={(e) => set({ text: e.target.value })} placeholder="ex.: EQUATORIAL" />
        </Field>
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1 text-[13px] font-medium">Tipos do extrato (vazio = todos)</legend>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {TYPES.map((t) => (
            <label key={t} className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" checked={form.types?.includes(t) ?? false} onChange={() => toggleType(t)} />
              {t}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo do lançamento" htmlFor="r-kind">
          <Select id="r-kind" value={form.kind} onChange={(e) => set({ kind: e.target.value as EntryKind })}>
            {(Object.keys(KIND_LABEL) as EntryKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Descrição na planilha" htmlFor="r-desc" hint="{NAME} = nome do favorecido">
          <Input id="r-desc" value={form.description ?? ''} onChange={(e) => set({ description: e.target.value.toLocaleUpperCase('pt-BR') })} />
        </Field>
      </div>
      {form.kind === 'transfer' ? (
        <Field label="Outra conta da transferência" htmlFor="r-acc">
          <Select id="r-acc" value={form.counterAccount ?? ''} onChange={(e) => set({ counterAccount: e.target.value })}>
            <option value="">Escolher na hora</option>
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>
        </Field>
      ) : form.kind !== 'ignore' ? (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria">
            <CategorySelect categories={categories} category={form.category ?? ''} onChange={(category) => set({ category, subcategory: '' })} />
          </Field>
          <Field label="Sub-categoria">
            <SubcategorySelect
              categories={categories}
              category={form.category ?? ''}
              subcategory={form.subcategory ?? ''}
              onChange={(subcategory) => set({ subcategory })}
            />
          </Field>
        </div>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit">Salvar</Button>
      </div>
    </form>
  );
}
