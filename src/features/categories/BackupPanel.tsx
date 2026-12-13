import { useRef, useSyncExternalStore } from 'react';
import { toast } from 'sonner';
import { Download, FolderOpen, RefreshCw, Save, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  backupSupported,
  buildSnapshot,
  chooseBackupFile,
  downloadSnapshot,
  getBackupStatus,
  openBackupFile,
  parseSnapshot,
  reauthorizeBackup,
  restoreSnapshot,
  subscribeBackup,
  writeBackup,
} from '@/db/backup';
import { formatDateTime } from '@/lib/format';

/** Keeps categories and rules safe: automatic file backup (Chrome) + manual export/import. */
export function BackupPanel() {
  const status = useSyncExternalStore(subscribeBackup, getBackupStatus);
  const fileInput = useRef<HTMLInputElement>(null);

  async function run(fn: () => Promise<unknown>, okMessage?: string) {
    try {
      await fn();
      if (okMessage) toast.success(okMessage);
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // user closed the picker
      toast.error(e instanceof Error ? e.message : 'Falhou.');
    }
  }

  async function restore(snapshot: Awaited<ReturnType<typeof openBackupFile>>) {
    if (!confirm('Substituir as categorias e regras atuais pelas do backup?')) return;
    await restoreSnapshot(snapshot);
    toast.success('Backup restaurado.');
  }

  return (
    <Card className="mb-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="text-primary size-4" />
            Backup das categorias e regras
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">Guarda uma cópia num arquivo, atualizada a cada alteração.</p>
          {status.state === 'ok' && (
            <p className="text-success mt-2 text-sm">
              Sincronizado com “{status.fileName}”{status.lastWrite ? ` · ${formatDateTime(status.lastWrite)}` : ''}
            </p>
          )}
          {status.state === 'needs-permission' && (
            <p className="text-warning mt-2 text-sm">O navegador precisa da sua permissão para gravar em “{status.fileName}”.</p>
          )}
          {status.state === 'error' && <p className="text-destructive mt-2 text-sm">Erro ao gravar o backup: {status.error}</p>}
          {status.state === 'none' && !backupSupported() && (
            <p className="text-warning mt-2 text-sm">Use Exportar/Importar JSON (ou o Chrome).</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {backupSupported() && status.state === 'needs-permission' && (
            <Button onClick={() => void run(reauthorizeBackup)}>
              <RefreshCw />
              Autorizar
            </Button>
          )}
          {backupSupported() && (
            <>
              <Button variant={status.fileName ? 'outline' : 'default'} onClick={() => void run(chooseBackupFile, 'Backup automático ligado.')}>
                <Save />
                {status.fileName ? 'Trocar arquivo' : 'Escolher arquivo de backup'}
              </Button>
              {status.state === 'ok' && (
                <Button variant="outline" onClick={() => void run(writeBackup, 'Backup gravado.')}>
                  <RefreshCw />
                  Gravar agora
                </Button>
              )}
              <Button variant="outline" onClick={() => void run(async () => restore(await openBackupFile()))}>
                <FolderOpen />
                Restaurar de arquivo
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => void run(async () => downloadSnapshot(await buildSnapshot()))}>
            <Download />
            Exportar JSON
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void run(async () => restore(parseSnapshot(await f.text())));
            }}
          />
          <Button variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload />
            Importar JSON
          </Button>
        </div>
      </div>
    </Card>
  );
}
