import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  AlertTriangle,
  Copy,
  Download,
  FileSpreadsheet,
  FileUp,
  Send,
  Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SendDialog } from './SendDialog';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { SortHeader } from '@/components/ui/sort-header';
import { Table, Td, Th, Thead, Tr } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { Pagination } from '@/components/shared/pagination';
import { StatCard } from '@/components/shared/stat-card';
import { db, setMeta, type SheetSnapshot } from '@/db/db';
import { mergeCategories, saveAccounts, saveRule } from '@/db/store';
import { categoriesFromBudget, accountsFromSheet } from '@/lib/categories';
import { MAIN_ACCOUNT, type Rule } from '@/lib/classify';
import { formatDate, sha256Hex } from '@/lib/format';
import { useAccounts, useCategories, useRules, useSheetSnapshot } from '@/lib/hooks';
import { formatBRL } from '@/lib/money';
import { normalize, readLancamento } from '@/lib/sheet-history';
import { toCsv, toSheetLines, toTsv } from '@/lib/sheet-export';
import { usePaged } from '@/lib/use-paged';
import { useSort, useSorted } from '@/lib/use-sort';
import { cn } from '@/lib/utils';
import { openWorkbook } from '@/lib/xlsx-read';
import { parseInterStatementLines, type ParsedStatement } from '@/lib/parsers/inter-statement';
import { buildRows, type EditableRow } from './build-rows';
import { SubcategorySelect } from './CategorySelect';

type Filter = 'all' | 'uncategorized' | 'duplicates' | 'selected';
type SortKey = 'date' | 'description' | 'cents';

const TRANSFER = '__transfer';
const IGNORE = '__ignore';

const needsCategory = (r: EditableRow) => r.kind !== 'transfer' && r.kind !== 'ignore' && !r.category;

async function readPdf(file: File) {
  const [pdfjs, worker, { extractPdfLines }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    import('@/lib/pdf-text'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const buffer = await file.arrayBuffer();
  const lines = await extractPdfLines(buffer, pdfjs);
  return { statement: parseInterStatementLines(lines), hash: await sha256Hex(buffer) };
}

export function ImportPage() {
  const categories = useCategories();
  const rules = useRules();
  const accounts = useAccounts();
  const sheet = useSheetSnapshot();

  const [statement, setStatement] = useState<ParsedStatement | null>(null);
  const [fileName, setFileName] = useState('');
  const [hash, setHash] = useState('');
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [alreadyImported, setAlreadyImported] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const sheetInput = useRef<HTMLInputElement>(null);

  const activeCategoryNames = useMemo(
    () => new Set(categories.filter((c) => c.active).map((c) => c.name)),
    [categories],
  );
  const ctx = useMemo(
    () => ({ rules, history: sheet?.entries ?? [], validCategories: activeCategoryNames }),
    [rules, sheet, activeCategoryNames],
  );

  // Re-apply rules / sheet history to rows the user has not touched whenever they change.
  useEffect(() => {
    if (!statement) return;
    setRows((prev) => buildRows(statement, ctx, sheet?.entries ?? [], prev));
  }, [statement, ctx, sheet]);

  const onPdf = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { statement: st, hash: h } = await readPdf(file);
      if (st.transactions.length === 0) throw new Error('Não encontrei lançamentos neste PDF. É um extrato do Inter?');
      const previous = await db.imports.where('fileHash').equals(h).first();
      setAlreadyImported(previous ? previous.createdAt : null);
      setRows([]);
      setStatement(st);
      setFileName(file.name);
      setHash(h);
      setFilter('all');
      if (st.balanceErrors.length) toast.warning(`${st.balanceErrors.length} linha(s) com saldo inconsistente: confira.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui ler o PDF.');
    } finally {
      setBusy(false);
    }
  }, []);

  async function onSheet(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const wb = openWorkbook(new Uint8Array(await file.arrayBuffer()));
      const entries = readLancamento(wb);
      const snapshot: SheetSnapshot = { loadedAt: new Date().toISOString(), fileName: file.name, entries };
      await setMeta('sheet', snapshot);
      const added = await mergeCategories(categoriesFromBudget(wb.readSheet('ORÇAMENTO')));
      const list = accountsFromSheet(wb.readSheet('CONTA-CARTÃO'));
      if (list.length) await saveAccounts(list);
      toast.success(
        `Planilha lida: ${entries.length} lançamentos${added ? `, ${added} categoria(s) nova(s)` : ''}.`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? `Planilha: ${e.message}` : 'Não consegui ler a planilha.');
    } finally {
      setBusy(false);
    }
  }

  const update = (id: string, patch: Partial<EditableRow>) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch, edited: true } : r)));

  async function createRule(row: EditableRow) {
    const t = row.raw;
    const name = t.counterparty || t.memo || t.type;
    const nameUpper = t.counterparty.toLocaleUpperCase('pt-BR');
    const rule: Rule = {
      id: `rule-${Date.now()}`,
      name,
      text: normalize(t.counterparty || t.memo),
      types: [t.type],
      kind: row.kind,
      description: nameUpper ? row.description.replace(nameUpper, '{NAME}') : row.description,
      category: row.kind === 'transfer' ? undefined : row.category || undefined,
      subcategory: row.kind === 'transfer' ? undefined : row.subcategory || undefined,
      counterAccount: row.kind === 'transfer' ? row.counterAccount || undefined : undefined,
    };
    await saveRule(rule);
    // The row that generated the rule is now consistent with it; rebuild the others.
    setRows((rs) => rs.map((r) => (r.id === row.id ? { ...r, edited: false } : r)));
    toast.success(`Regra criada para “${name}”. Aplicada aos demais lançamentos parecidos.`);
  }

  const counts = useMemo(
    () => ({
      all: rows.length,
      uncategorized: rows.filter((r) => r.selected && needsCategory(r)).length,
      duplicates: rows.filter((r) => r.duplicate).length,
      selected: rows.filter((r) => r.selected).length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const term = normalize(search);
    return rows.filter((r) => {
      if (filter === 'uncategorized' && !(r.selected && needsCategory(r))) return false;
      if (filter === 'duplicates' && !r.duplicate) return false;
      if (filter === 'selected' && !r.selected) return false;
      return !term || normalize(`${r.description} ${r.category} ${r.subcategory} ${r.raw.counterparty}`).includes(term);
    });
  }, [rows, filter, search]);

  const { sort, toggle } = useSort<SortKey>({ key: 'date', dir: 'asc' }, ['cents']);
  const sorted = useSorted(filtered, sort, {
    date: (r) => `${r.date}-${String(r.raw.index).padStart(4, '0')}`,
    description: (r) => r.description,
    cents: (r) => r.cents,
  });
  const { items, pagination } = usePaged(sorted, 20, `${filter}|${search}|${sort.key}:${sort.dir}`);

  const lines = useMemo(() => toSheetLines(rows), [rows]);
  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const r of rows) {
      if (!r.selected || r.kind === 'ignore') continue;
      if (r.cents >= 0) income += r.cents;
      else expense += r.cents;
    }
    return { income, expense };
  }, [rows]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of lines) {
      if (l.account !== MAIN_ACCOUNT) continue;
      const k = l.category ? `${l.category} / ${l.subcategory || '—'}` : 'Transferências / sem categoria';
      map.set(k, (map.get(k) ?? 0) + l.cents);
    }
    return [...map.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  }, [lines]);

  async function copy() {
    await navigator.clipboard.writeText(toTsv(lines));
    toast.success(`${lines.length} linha(s) copiadas. Cole na 1ª célula vazia de DATA.`);
    void markDone();
  }
  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(lines)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `lancamentos-${statement?.periodFrom ?? 'extrato'}-a-${statement?.periodTo ?? ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    void markDone();
  }
  async function markDone() {
    if (!statement) return;
    await db.imports.add({
      createdAt: new Date().toISOString(),
      fileName,
      fileHash: hash,
      periodFrom: statement.periodFrom,
      periodTo: statement.periodTo,
      lines: lines.length,
      incomeCents: totals.income,
      expenseCents: totals.expense,
    });
    setAlreadyImported(new Date().toISOString());
    toast.success('Importação registrada no histórico.');
  }

  const calcFinal = statement?.transactions.at(-1)?.balanceCents ?? null;
  const balanceOk =
    statement && statement.balanceErrors.length === 0 && (statement.finalBalanceCents === null || statement.finalBalanceCents === calcFinal);
  const otherAccounts = accounts.filter((a) => a !== MAIN_ACCOUNT);

  const FilterChip = ({ id, label, n }: { id: Filter; label: string; n: number }) => (
    <button
      onClick={() => setFilter(id)}
      className={cn(
        'rounded-full border px-3 py-1 text-xs font-medium',
        filter === id ? 'border-primary bg-primary-soft text-accent-foreground' : 'bg-card text-muted-foreground',
      )}
    >
      {label} <span className="tabular-nums">({n})</span>
    </button>
  );

  return (
    <>
      <PageHeader
        title="Importar extrato"
        description="Leia o PDF, revise e envie para a planilha."
        actions={
          <>
            <input ref={sheetInput} type="file" accept=".xlsm,.xlsx" hidden onChange={(e) => (void onSheet(e.target.files?.[0]), (e.target.value = ''))} />
            <Button variant="outline" onClick={() => sheetInput.current?.click()} disabled={busy}>
              <FileSpreadsheet />
              {sheet ? 'Atualizar planilha' : 'Carregar planilha'}
            </Button>
            <input ref={pdfInput} type="file" accept="application/pdf" hidden onChange={(e) => (void onPdf(e.target.files?.[0]), (e.target.value = ''))} />
            <Button onClick={() => pdfInput.current?.click()} disabled={busy}>
              <FileUp />
              {statement ? 'Trocar PDF' : 'Escolher PDF'}
            </Button>
          </>
        }
      />

      <p className="text-muted-foreground mb-4 text-xs">
        {sheet
          ? `Planilha lida: ${sheet.entries.length} lançamentos (usada para duplicados e sugestões).`
          : 'Carregue a planilha (.xlsm) para detectar duplicados e aprender com o seu histórico.'}
      </p>

      {!statement ? (
        <Card
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void onPdf(e.dataTransfer.files?.[0]);
          }}
        >
          <EmptyState
            icon={FileUp}
            title={busy ? 'Lendo o PDF…' : 'Arraste o extrato em PDF aqui'}
            description="Extrato do Banco Inter PJ. Lido só no seu navegador."
            action={
              <Button onClick={() => pdfInput.current?.click()} disabled={busy}>
                Escolher PDF
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {alreadyImported && (
            <div className="bg-warning-soft text-warning flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm">
              <AlertTriangle className="size-4" />
              Este mesmo PDF já foi marcado como lançado em {new Date(alreadyImported).toLocaleString('pt-BR')}.
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard
              label="Período"
              value={statement.periodFrom && statement.periodTo ? `${formatDate(statement.periodFrom)} a ${formatDate(statement.periodTo)}` : '—'}
              hint={
                <>
                  {statement.transactions.length} lançamentos ·{' '}
                  {balanceOk ? <span className="text-success">saldo confere</span> : <span className="text-destructive">saldo não confere</span>}
                </>
              }
            />
            <StatCard label="Entradas" value={formatBRL(totals.income)} tone="success" />
            <StatCard label="Saídas" value={formatBRL(totals.expense)} tone="danger" />
          </div>

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
              <FilterChip id="all" label="Todos" n={counts.all} />
              <FilterChip id="uncategorized" label="Sem categoria" n={counts.uncategorized} />
              {counts.duplicates > 0 && <FilterChip id="duplicates" label="Duplicados" n={counts.duplicates} />}
              <Input className="ml-auto max-w-64" placeholder="Buscar…" aria-label="Buscar" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Table className="[&_td]:px-2 [&_td]:py-1.5 [&_th]:px-2">
              <Thead>
                <tr>
                  <Th className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Marcar todos os filtrados"
                      checked={filtered.length > 0 && filtered.every((r) => r.selected)}
                      onChange={(e) => {
                        const ids = new Set(filtered.map((r) => r.id));
                        setRows((rs) => rs.map((r) => (ids.has(r.id) ? { ...r, selected: e.target.checked, edited: true } : r)));
                      }}
                    />
                  </Th>
                  <SortHeader label="Data" sortKey="date" sort={sort} onSort={toggle} />
                  <SortHeader label="Valor" sortKey="cents" sort={sort} onSort={toggle} align="right" />
                  <SortHeader label="Descrição" sortKey="description" sort={sort} onSort={toggle} />
                  <Th>Categoria</Th>
                  <Th>Sub-categoria</Th>
                  <Th className="w-9" />
                </tr>
              </Thead>
              <tbody>
                {items.map((r) => {
                  return (
                    <Tr key={r.id} className={cn(!r.selected && 'opacity-55', r.duplicate && 'bg-warning-soft/40')}>
                      <Td>
                        <input type="checkbox" aria-label="Incluir" checked={r.selected} onChange={(e) => update(r.id, { selected: e.target.checked })} />
                      </Td>
                      <Td className="text-muted-foreground whitespace-nowrap tabular-nums">{formatDate(r.date).slice(0, 5)}</Td>
                      <Td className={cn('text-right font-medium whitespace-nowrap tabular-nums', r.cents < 0 ? 'text-destructive' : 'text-success')}>
                        {formatBRL(r.cents)}
                      </Td>
                      <Td className="min-w-56">
                        <Input className="h-8" value={r.description} onChange={(e) => update(r.id, { description: e.target.value.toLocaleUpperCase('pt-BR') })} />
                        {r.duplicate && <Badge variant="warning" className="mt-1">já na planilha</Badge>}
                      </Td>
                      <Td className="min-w-48">
                        <Select
                          className="h-8"
                          aria-label="Categoria"
                          value={r.kind === 'transfer' ? TRANSFER : r.kind === 'ignore' ? IGNORE : r.category}
                          aria-invalid={needsCategory(r) && r.selected ? true : undefined}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === TRANSFER) update(r.id, { kind: 'transfer', category: '', subcategory: '' });
                            else if (v === IGNORE) update(r.id, { kind: 'ignore', category: '', subcategory: '' });
                            else update(r.id, { kind: r.cents < 0 ? 'expense' : 'income', category: v, subcategory: '' });
                          }}
                        >
                          <option value="">— escolher —</option>
                          {categories
                            .filter((c) => c.active || c.name === r.category)
                            .map((c) => (
                              <option key={c.name} value={c.name}>
                                {c.name.trim()}
                              </option>
                            ))}
                          <option value={TRANSFER}>↔ Transferência entre contas</option>
                          <option value={IGNORE}>✕ Não lançar</option>
                        </Select>
                      </Td>
                      <Td className="min-w-48">
                        {r.kind === 'transfer' ? (
                          <Select className="h-8" value={r.counterAccount} aria-label="Outra conta" onChange={(e) => update(r.id, { counterAccount: e.target.value })}>
                            <option value="">Sem contrapartida</option>
                            {otherAccounts.map((a) => (
                              <option key={a} value={a}>
                                {r.cents < 0 ? 'Para' : 'De'}: {a}
                              </option>
                            ))}
                          </Select>
                        ) : r.kind === 'ignore' ? null : (
                          <SubcategorySelect
                            className="h-8"
                            categories={categories}
                            category={r.category}
                            subcategory={r.subcategory}
                            onChange={(subcategory) => update(r.id, { subcategory })}
                          />
                        )}
                      </Td>
                      <Td>
                        {r.edited && r.kind !== 'ignore' && (
                          <Button variant="ghost" size="icon" className="size-8" title="Criar regra com esta classificação" onClick={() => void createRule(r)}>
                            <Wand2 />
                          </Button>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
            {filtered.length === 0 && <p className="text-muted-foreground px-4 py-8 text-center text-sm">Nenhum lançamento neste filtro.</p>}
            <Pagination {...pagination} />
          </Card>

          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm">
              <strong>{lines.length}</strong> linha(s) para lançar
              {counts.uncategorized > 0 && <span className="text-warning"> · {counts.uncategorized} sem categoria</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={lines.length === 0} onClick={download}>
                <Download />
                CSV
              </Button>
              <Button variant="outline" disabled={lines.length === 0} onClick={() => void copy()}>
                <Copy />
                Copiar
              </Button>
              <Button disabled={lines.length === 0} onClick={() => setSendOpen(true)}>
                <Send />
                Enviar para o Google Sheets
              </Button>
            </div>
          </Card>

          <details className="bg-card rounded-xl border px-5 py-3">
            <summary className="cursor-pointer text-sm font-medium">Totais por categoria</summary>
            <div className="mt-3 grid max-h-64 gap-x-8 gap-y-1 overflow-auto text-sm sm:grid-cols-2">
              {byCategory.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b py-1">
                  <span className="truncate">{k}</span>
                  <span className={cn('tabular-nums', v < 0 ? 'text-destructive' : 'text-success')}>{formatBRL(v)}</span>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
      <SendDialog open={sendOpen} onOpenChange={setSendOpen} lines={lines} onSent={() => void markDone()} />
    </>
  );
}
