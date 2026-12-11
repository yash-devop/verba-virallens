export type TableRows = string[][];

const MAX_TABLE_CHUNK_CHARS = 900;

const cleanCell = (value: string) =>
  value.replace(/\s+/g, " ").trim().replace(/\|/g, "\\|");

export const normalizeTable = (rows: TableRows): TableRows => {
  const cleaned = rows
    .map((row) => row.map(cleanCell))
    .filter((row) => row.some((cell) => cell.length > 0));

  if (cleaned.length < 2) return [];

  const width = Math.max(...cleaned.map((row) => row.length));

  const padded = cleaned.map((row) => [
    ...row,
    ...Array<string>(width - row.length).fill(""),
  ]);

  const keepColumn = Array.from({ length: width }, (_, index) =>
    padded.some((row) => row[index] !== ""),
  );

  if (keepColumn.filter(Boolean).length < 2) return [];

  return padded.map((row) => row.filter((_, index) => keepColumn[index]));
};

const toRow = (row: string[]) => `| ${row.join(" | ")} |`;

const toDivider = (row: string[]) => `| ${row.map(() => "---").join(" | ")} |`;

export const chunkTable = (
  rows: TableRows,
  maxChars = MAX_TABLE_CHUNK_CHARS,
): string[] => {
  const table = normalizeTable(rows);
  const header = table[0];
  if (!header) return [];

  const body = table.slice(1);
  const head = `${toRow(header)}\n${toDivider(header)}`;

  const chunks: string[] = [];
  let current = head;

  for (const row of body) {
    const line = `\n${toRow(row)}`;

    if (current.length + line.length > maxChars && current !== head) {
      chunks.push(current);
      current = `${head}${line}`;
    } else {
      current += line;
    }
  }

  chunks.push(current);

  return chunks;
};

export const chunkTables = (tables: TableRows[]) =>
  tables.flatMap((table) => chunkTable(table));
