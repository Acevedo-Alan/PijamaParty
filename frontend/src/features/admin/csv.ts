/** Text separated by commas, quoted as RFC 4180 says. Null when a quote is never closed or closes before its value ends. */
export function parseCsv(text: string): string[][] | null {
  const rows: string[][] = [];
  let row: string[] = [];
  let at = 0;
  for (;;) {
    let value = '';
    if (text[at] === '"') {
      at++;
      for (;;) {
        const quote = text.indexOf('"', at);
        if (quote === -1) {
          return null;
        }
        value += text.slice(at, quote);
        at = quote + 1;
        if (text[at] !== '"') {
          break;
        }
        value += '"';
        at++;
      }
      if (at < text.length && !',\r\n'.includes(text.charAt(at))) {
        return null;
      }
    } else {
      const start = at;
      while (at < text.length && !',\r\n'.includes(text.charAt(at))) {
        at++;
      }
      value = text.slice(start, at);
    }
    row.push(value);
    if (text[at] === ',') {
      at++;
      continue;
    }
    // An empty line is not a row.
    if (row.length > 1 || row[0] !== '') {
      rows.push(row);
    }
    row = [];
    if (text[at] === '\r') {
      at++;
    }
    if (text[at] === '\n') {
      at++;
    }
    if (at >= text.length) {
      return rows;
    }
  }
}

function quoted(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** With a BOM, so a spreadsheet reads its accents. */
export function csvFile(rows: string[][]): Blob {
  return new Blob([`\uFEFF${rows.map((row) => row.map(quoted).join(',')).join('\r\n')}\r\n`], {
    type: 'text/csv;charset=utf-8',
  });
}

/** A text a spreadsheet would run as a formula is shown as text instead. */
export function plainCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
