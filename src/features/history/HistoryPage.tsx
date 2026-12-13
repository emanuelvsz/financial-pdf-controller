import { useLiveQuery } from 'dexie-react-hooks';
import { History } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Table, Td, Th, Thead } from '@/components/ui/table';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { db } from '@/db/db';
import { formatDate, formatDateTime } from '@/lib/format';
import { formatBRL } from '@/lib/money';

export function HistoryPage() {
  const imports = useLiveQuery(() => db.imports.orderBy('createdAt').reverse().toArray(), [], []);
  return (
    <>
      <PageHeader
        title="Histórico de importações"
        description="Extratos já lançados na planilha."
      />
      <Card className="overflow-hidden">
        {imports.length === 0 ? (
          <EmptyState icon={History} title="Nenhuma importação registrada" description="Aparecem aqui depois de enviados." />
        ) : (
          <Table>
            <Thead>
              <tr>
                <Th>Registrado em</Th>
                <Th>Arquivo</Th>
                <Th>Período</Th>
                <Th className="text-right">Linhas</Th>
                <Th className="text-right">Entradas</Th>
                <Th className="text-right">Saídas</Th>
              </tr>
            </Thead>
            <tbody>
              {imports.map((i) => (
                <tr key={i.id} className="border-b last:border-0">
                  <Td>{formatDateTime(i.createdAt)}</Td>
                  <Td className="max-w-64 truncate">{i.fileName}</Td>
                  <Td>{i.periodFrom && i.periodTo ? `${formatDate(i.periodFrom)} a ${formatDate(i.periodTo)}` : '—'}</Td>
                  <Td className="text-right tabular-nums">{i.lines}</Td>
                  <Td className="text-success text-right tabular-nums">{formatBRL(i.incomeCents)}</Td>
                  <Td className="text-destructive text-right tabular-nums">{formatBRL(i.expenseCents)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
