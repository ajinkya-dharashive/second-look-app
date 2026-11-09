/** Escapes text for HTML. Every user-supplied or car-supplied string goes through this before it is placed in a page. */
export function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Lines of plain text as a preformatted block: the fallback for any report section without its own layout. */
export function preBlock(lines: string[]): string {
  return `<pre>${esc(lines.join('\n'))}</pre>`;
}

export const DISCLAIMER =
  'This report is a reading of what the car told a plug-in scanner at one moment. It is not a diagnosis or a safety inspection. Codes point to where to look, not always to what is broken. Have a qualified mechanic confirm any repair.';

/** Self-contained page: inline styles only, no fonts or images, black and white safe, fits A4 and Letter. */
export const REPORT_CSS = `
*{box-sizing:border-box}
body{font-family:-apple-system,Helvetica,Arial,sans-serif;color:#000;font-size:11pt;line-height:1.4;margin:0;padding:0 4px}
h1{font-size:18pt;margin:0 0 2px}
h2{font-size:12pt;margin:16px 0 6px;padding-bottom:2px;border-bottom:1.5px solid #000;text-transform:uppercase;letter-spacing:.04em}
.sub{margin:0;color:#333;font-size:10pt}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin:4px 0}
th,td{border:1px solid #666;padding:4px 6px;text-align:left;vertical-align:top;font-size:10pt;word-wrap:break-word;overflow-wrap:anywhere}
th{background:#e8e8e8}
tr{page-break-inside:avoid}
pre{white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere;font-family:Menlo,Courier,monospace;font-size:9.5pt;margin:4px 0}
.chip{display:inline-block;border:1px solid #000;border-radius:9px;padding:0 6px;font-size:9pt;font-weight:bold}
.chip.Critical{background:#000;color:#fff}
.muted{color:#333}
.disclaimer{margin-top:18px;padding-top:6px;border-top:1px solid #666;font-size:9pt;color:#333}
section{page-break-inside:avoid}
`;

/** Wraps body markup in a complete HTML document. */
export function htmlDocument(title: string, body: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${REPORT_CSS}</style></head><body>${body}<p class="disclaimer">${esc(DISCLAIMER)}</p></body></html>`;
}

/** A table from a header row and body rows. Cells are already-escaped markup. */
export function table(head: string[], rows: string[][], widths?: string[]): string {
  const cols = widths ? `<colgroup>${widths.map((w) => `<col style="width:${w}">`).join('')}</colgroup>` : '';
  return `<table>${cols}<thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
