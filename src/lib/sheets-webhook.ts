import { getMeta, setMeta } from '@/db/db';
import type { SheetLine } from '@/lib/sheet-export';
// Raw text of the Apps Script shown in the UI so the user can paste it into the spreadsheet.
import appsScript from '../../apps-script/Code.gs?raw';

export const APPS_SCRIPT_SOURCE: string = appsScript;

/** Token is a secret: stored only in this browser's IndexedDB, never in the JSON backup. */
export type WebhookConfig = { url: string; token: string };

export const getWebhook = () => getMeta<WebhookConfig>('webhook');
export const saveWebhook = (c: WebhookConfig) => setMeta('webhook', c);

export type SendResult = { confirmed: boolean; firstRow?: number; lastRow?: number; count?: number };

/** POSTs the lines to the Apps Script web app. text/plain avoids a CORS preflight. */
export async function sendToSheet(config: WebhookConfig, lines: SheetLine[]): Promise<SendResult> {
  const init: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: config.token, lines }),
  };
  try {
    const res = await fetch(config.url, init);
    const data = (await res.json()) as { ok: boolean; error?: string; firstRow?: number; lastRow?: number; count?: number };
    if (!data.ok) throw new Error(data.error ?? 'O script recusou o envio.');
    return { confirmed: true, ...data };
  } catch (e) {
    if (e instanceof TypeError) {
      // Browser blocked reading the answer (CORS/redirect). The request may still have gone through.
      await fetch(config.url, { ...init, mode: 'no-cors' });
      return { confirmed: false };
    }
    throw e;
  }
}
