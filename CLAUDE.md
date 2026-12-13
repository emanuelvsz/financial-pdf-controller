# financial-pdf-controller

Lê o extrato PDF do Banco Inter PJ ou do Bradesco PJ (Lira Locações; o banco é detectado sozinho), sugere categorias, deixa revisar e prepara as linhas para a aba
LANÇAMENTO da planilha de controle financeiro (Excel no OneDrive de terceiro): copiar/colar ou CSV.
Sem integração automática: a planilha é de outra conta; só o usuário confirma que colou ("Já colei na planilha").

## Stack
Vite + React 19 + TS + Tailwind 4 (tema do bakery-orders), Dexie (IndexedDB), pdfjs-dist, fflate. Sem backend.

## Regras
- Parsers em `src/lib/parsers/` (`inter-statement`, `bradesco-statement`, `index` detecta o banco). Todo parser valida saldo linha a linha.
- Transferência entre Inter e Bradesco lança só o lado do extrato importado (o outro lado vem do outro extrato), para não duplicar.
- Valores em centavos (Int); datas ISO `aaaa-mm-dd`. Código em inglês, textos de UI em português.
- Dados reais NUNCA vão ao git (`fixtures/`, PDFs, planilhas ficam no .gitignore).
- Nomes de categoria precisam ser idênticos aos da planilha (VLOOKUP/SUMIFS). Categorias não são excluídas: só desativadas.
- Toda gravação de categorias/regras passa por `src/db/store.ts` (reescreve o arquivo de backup).

## Comandos
`pnpm dev` (:5174) · `pnpm test` · `pnpm lint` · `pnpm build` · `pnpm seed:categories [planilha.xlsm]`
(regera `src/data/categories.seed.json` e `accounts.seed.json` a partir da aba ORÇAMENTO/CONTA-CARTÃO).
Testes de integração usam `fixtures/extrato-inter.pdf`, `fixtures/extrato-bradesco.pdf` e `fixtures/planilha.xlsm` (ignorados se ausentes).
