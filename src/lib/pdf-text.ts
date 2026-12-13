/** Extracts visual text lines from a PDF with pdf.js (works in browser and node). */
type PdfModule = typeof import('pdfjs-dist');

type TextItem = { str: string; transform: number[]; width: number; hasEOL?: boolean };

export async function extractPdfLines(data: ArrayBuffer | Uint8Array, pdfjs: PdfModule) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, { x: number; w: number; s: string }[]>();
    for (const item of content.items as TextItem[]) {
      if (!('str' in item) || !item.str) continue;
      const y = Math.round(item.transform[5] / 3); // tolerance: items of one row differ slightly
      const row = rows.get(y) ?? [];
      row.push({ x: item.transform[4], w: item.width, s: item.str });
      rows.set(y, row);
    }
    [...rows.entries()]
      .sort((a, b) => b[0] - a[0]) // top to bottom
      .forEach(([, row]) => {
        lines.push(joinRow(row.sort((x, y) => x.x - y.x)));
      });
  }
  return lines;
}

/** Joins fragments of one row: a space only where there is a real horizontal gap. */
function joinRow(row: { x: number; w: number; s: string }[]): string {
  let out = '';
  let end = Number.NEGATIVE_INFINITY;
  for (const r of row) {
    const gap = r.x - end;
    if (out && gap > 1.2 && !out.endsWith(' ') && !r.s.startsWith(' ')) out += ' ';
    out += r.s;
    end = r.x + r.w;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Text lines in the PDF's own reading order (a line ends where the producer marked an end of line).
 * Needed for layouts whose columns sit at different heights (Bradesco), where grouping by height
 * would interleave rows.
 */
export async function extractPdfStreamLines(data: ArrayBuffer | Uint8Array, pdfjs: PdfModule) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    let current = '';
    for (const item of content.items as TextItem[]) {
      if (!('str' in item)) continue;
      current += item.str.trim() ? `${current ? ' ' : ''}${item.str.trim()}` : '';
      if (item.hasEOL && current) {
        lines.push(current);
        current = '';
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}
