/**
 * Recebe as linhas do Controle Financeiro e grava na aba LANÇAMENTO (colunas B a G).
 * Como usar: na planilha do Google, Extensões > Apps Script, cole este código, troque o TOKEN,
 * Implantar > Nova implantação > Aplicativo da Web (executar como: você; acesso: qualquer pessoa)
 * e copie a URL /exec para o sistema.
 */
const TOKEN = 'TROQUE-ESTE-TOKEN';
const SHEET_NAME = 'LANÇAMENTO';
const FIRST_ROW = 8;

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.token !== TOKEN) return json({ ok: false, error: 'Token inválido.' });
    const lines = body.lines || [];
    if (!lines.length) return json({ ok: false, error: 'Nenhuma linha.' });

    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAME);
    const col = sheet.getRange(FIRST_ROW, 2, sheet.getMaxRows() - FIRST_ROW + 1, 1).getValues();
    let start = FIRST_ROW;
    for (let i = 0; i < col.length; i++) {
      if (col[i][0] === '' || col[i][0] === null) { start = FIRST_ROW + i; break; }
      start = FIRST_ROW + i + 1;
    }
    if (start + lines.length - 1 > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), lines.length);
    const values = lines.map(function (l) {
      const p = l.date.split('-');
      return [new Date(+p[0], +p[1] - 1, +p[2]), l.description, l.account, l.cents / 100, l.category, l.subcategory];
    });
    sheet.getRange(start, 2, values.length, 6).setValues(values);
    lock.releaseLock();
    return json({ ok: true, firstRow: start, lastRow: start + values.length - 1, count: values.length });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
