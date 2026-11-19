export function* csvRecords(source: string): Generator<string[], void> {
  let record = 1;
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  const malformed = () => new Error(`Invalid CSV quoting in record ${record}.`);
  for (let i = source.startsWith("\uFEFF") ? 1 : 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (source[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === "," || ch === "\r" || ch === "\n") {
      row.push(cell);
      cell = "";
      closed = false;
      if (ch !== ",") {
        yield row;
        record++;
        row = [];
        if (ch === "\r" && source[i + 1] === "\n") i++;
      }
    } else if (closed) throw malformed();
    else if (ch === '"') {
      if (cell.length) throw malformed();
      quoted = true;
    } else cell += ch;
  }
  if (quoted) throw malformed();
  if (cell.length || row.length || closed) yield [...row, cell];
}
