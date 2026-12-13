import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Copy, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/input';
import type { SheetLine } from '@/lib/sheet-export';
import { APPS_SCRIPT_SOURCE, getWebhook, saveWebhook, sendToSheet } from '@/lib/sheets-webhook';

export function SendDialog({
  open,
  onOpenChange,
  lines,
  onSent,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  lines: SheetLine[];
  onSent: () => void;
}) {
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  useEffect(() => {
    if (!open) return;
    void getWebhook().then((c) => {
      setUrl(c?.url ?? '');
      setToken(c?.token ?? '');
      setShowSetup(!c);
    });
  }, [open]);

  async function send() {
    setBusy(true);
    try {
      const config = { url: url.trim(), token: token.trim() };
      await saveWebhook(config);
      const r = await sendToSheet(config, lines);
      toast.success(
        r.confirmed
          ? `${r.count} linha(s) gravadas na planilha (linhas ${r.firstRow} a ${r.lastRow}).`
          : 'Enviado, mas o navegador não deixou ler a resposta: confira a aba LANÇAMENTO antes de enviar de novo.',
      );
      onSent();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Falha no envio.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogTitle>Enviar para o Google Sheets</DialogTitle>
        <DialogDescription>
          {lines.length} linha(s) serão gravadas ao fim da aba LANÇAMENTO.
        </DialogDescription>
        <Field label="URL do aplicativo da Web (termina em /exec)" htmlFor="wh-url">
          <Input id="wh-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" />
        </Field>
        <Field label="Token" htmlFor="wh-token" hint="O mesmo valor de TOKEN no script. Fica só neste navegador.">
          <Input id="wh-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
        <button type="button" className="text-primary text-left text-sm underline" onClick={() => setShowSetup((v) => !v)}>
          {showSetup ? 'Ocultar' : 'Como configurar (uma vez)'}
        </button>
        {showSetup && (
          <div className="bg-muted/60 grid gap-2 rounded-lg p-3 text-sm">
            <ol className="list-decimal space-y-1 pl-5">
              <li>Suba a planilha ao Google Drive e abra como Google Sheets (a aba precisa se chamar LANÇAMENTO).</li>
              <li>Extensões → Apps Script. Apague o conteúdo e cole o código abaixo; troque o TOKEN por uma senha sua.</li>
              <li>Implantar → Nova implantação → Aplicativo da Web. Executar como: você. Quem tem acesso: qualquer pessoa.</li>
              <li>Autorize, copie a URL /exec e cole aqui junto com o token.</li>
            </ol>
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => void navigator.clipboard.writeText(APPS_SCRIPT_SOURCE).then(() => toast.success('Código copiado.'))}
            >
              <Copy />
              Copiar o código do script
            </Button>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button disabled={busy || !url.trim() || !token.trim() || lines.length === 0} onClick={() => void send()}>
            <Send />
            {busy ? 'Enviando…' : 'Enviar agora'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
