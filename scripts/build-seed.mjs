// Generates src/data/categories.seed.json and accounts.seed.json from the spreadsheet.
// Usage: pnpm seed:categories [path/to/planilha.xlsm]   (default: fixtures/planilha.xlsm)
import { readFileSync, writeFileSync } from 'node:fs';

const { openWorkbook } = await import('../src/lib/xlsx-read.ts');
const { categoriesFromBudget, accountsFromSheet } = await import('../src/lib/categories.ts');

const file = process.argv[2] ?? 'fixtures/planilha.xlsm';
const wb = openWorkbook(new Uint8Array(readFileSync(file)));
const categories = categoriesFromBudget(wb.readSheet('ORÇAMENTO'));
const accounts = accountsFromSheet(wb.readSheet('CONTA-CARTÃO'));

writeFileSync('src/data/categories.seed.json', JSON.stringify(categories, null, 2) + '\n');
writeFileSync('src/data/accounts.seed.json', JSON.stringify(accounts, null, 2) + '\n');
console.log(`${categories.length} categorias, ${categories.reduce((n, c) => n + c.subcategories.length, 0)} sub-categorias, ${accounts.length} contas`);
