import { unzipSync, strFromU8 } from 'fflate';

/** Minimal .xlsx/.xlsm reader (no DOM, works in browser and node). Only reads cell values. */
export type SheetRows = Map<number, Map<string, string>>;

export type Workbook = {
  sheetNames: string[];
  /** Rows of a sheet: row number -> column letter -> cell text (shared strings resolved). */
  readSheet(name: string): SheetRows;
};

const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

function attr(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decode(m[1]) : undefined;
}

export function openWorkbook(bytes: Uint8Array): Workbook {
  const files = unzipSync(bytes, {
    filter: (f) => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(f.name),
  });
  const text = (path: string) => (files[path] ? strFromU8(files[path]) : '');

  const shared: string[] = [];
  for (const si of text('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)) {
    let s = '';
    for (const t of si[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) s += decode(t[1]);
    shared.push(s);
  }

  const rels = new Map<string, string>();
  for (const r of text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b[^>]*>/g)) {
    const id = attr(r[0], 'Id');
    const target = attr(r[0], 'Target');
    if (id && target) rels.set(id, target.replace(/^\/?(xl\/)?/, ''));
  }
  const sheets = new Map<string, string>();
  for (const s of text('xl/workbook.xml').matchAll(/<sheet\b[^>]*>/g)) {
    const name = attr(s[0], 'name');
    const rid = attr(s[0], 'r:id');
    const target = rid ? rels.get(rid) : undefined;
    if (name && target) sheets.set(name, `xl/${target}`);
  }

  return {
    sheetNames: [...sheets.keys()],
    readSheet(name) {
      const path = sheets.get(name);
      if (!path || !files[path]) throw new Error(`Aba não encontrada: ${name}`);
      const rows: SheetRows = new Map();
      const xml = text(path);
      for (const c of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = attr(c[1], 'r');
        const body = c[2];
        if (!ref || !body) continue;
        const v = body.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const type = attr(c[1], 't');
        let value: string;
        if (type === 'inlineStr') {
          value = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decode(t[1])).join('');
        } else if (!v) {
          continue;
        } else if (type === 's') {
          value = shared[Number(v[1])] ?? '';
        } else {
          value = decode(v[1]);
        }
        const m = ref.match(/^([A-Z]+)(\d+)$/);
        if (!m) continue;
        const rowNum = Number(m[2]);
        const row = rows.get(rowNum) ?? new Map<string, string>();
        row.set(m[1], value);
        rows.set(rowNum, row);
      }
      return rows;
    },
  };
}

/** Excel serial date (1900 system) -> ISO yyyy-mm-dd. */
export function excelSerialToIso(serial: number): string {
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  return new Date(ms).toISOString().slice(0, 10);
}
