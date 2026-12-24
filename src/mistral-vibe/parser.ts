export type MistralVibeModelRow = {
  model: string;
  docsSlug: string | null;
  priceInput: number;
  priceCachedInput: number | null;
  priceOutput: number;
};

const FN = "parseMistralVibePricingMarkdown";

const SECTION_HEADING = "generalist models";
const EXPECTED_HEADERS = ["Model", "Input", "Cached input", "Output"] as const;

type Table = {
  section: string | null;
  headers: string[];
  rows: { cells: string[]; line: number }[];
  line: number;
};

export function parseMistralVibePricingMarkdown(text: string): MistralVibeModelRow[] {
  const tables = parseTablesBySection(text);
  const matching = tables.filter(
    (table) =>
      table.section?.toLowerCase() === SECTION_HEADING &&
      sameHeaders(table.headers, EXPECTED_HEADERS),
  );

  if (matching.length === 0) {
    throw new Error(
      `${FN}: "Generalist models" pricing table (${EXPECTED_HEADERS.join(" / ")}) not found -- page structure may have changed`,
    );
  }
  if (matching.length > 1) {
    throw new Error(
      `${FN}: multiple "Generalist models" pricing tables found -- page structure may have changed`,
    );
  }

  const table = matching[0];
  if (!table || table.rows.length === 0) {
    throw new Error(
      `${FN}: "Generalist models" pricing table at line ${table?.line ?? 0} has no rows`,
    );
  }

  const seen = new Set<string>();
  const rows: MistralVibeModelRow[] = [];

  for (const { cells, line } of table.rows) {
    if (cells.length !== EXPECTED_HEADERS.length) {
      throw new Error(
        `${FN}: line ${line} has ${cells.length} columns, expected ${EXPECTED_HEADERS.length}`,
      );
    }

    const { model, docsSlug } = parseModelCell(cells[0] ?? "", line);
    if (seen.has(model)) {
      throw new Error(`${FN}: duplicate model "${model}" at line ${line}`);
    }
    seen.add(model);

    rows.push({
      model,
      docsSlug,
      priceInput: parseRequiredUsdPerMillion(cells[1] ?? "", "Input", model, line),
      priceCachedInput: parseOptionalUsdPerMillion(cells[2] ?? "", "Cached input", model, line),
      priceOutput: parseRequiredUsdPerMillion(cells[3] ?? "", "Output", model, line),
    });
  }

  return rows;
}

function parseModelCell(raw: string, line: number): { model: string; docsSlug: string | null } {
  const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw.trim());
  const model = cleanCell(linkMatch ? (linkMatch[1] ?? "") : raw);
  if (model === "") {
    throw new Error(`${FN}: line ${line} has an empty model name`);
  }

  let docsSlug: string | null = null;
  if (linkMatch) {
    const href = (linkMatch[2] ?? "").trim();
    const slugMatch = /\/models\/([^/?#]+?)(?:\.md)?(?:[?#].*)?$/.exec(href);
    if (slugMatch?.[1]) {
      docsSlug = slugMatch[1];
    }
  }

  return { model, docsSlug };
}

function parseRequiredUsdPerMillion(
  raw: string,
  column: string,
  model: string,
  line: number,
): number {
  const value = parseUsdPerMillion(raw);
  if (value === null) {
    throw new Error(
      `${FN}: line ${line} (${model}) ${column} is not a USD per 1M tokens price (${JSON.stringify(cleanCell(raw))})`,
    );
  }
  return value;
}

function parseOptionalUsdPerMillion(
  raw: string,
  column: string,
  model: string,
  line: number,
): number | null {
  const text = cleanCell(raw);
  if (isPlaceholder(text)) return null;
  const value = parseUsdPerMillion(text);
  if (value === null) {
    throw new Error(
      `${FN}: line ${line} (${model}) ${column} is not a USD per 1M tokens price (${JSON.stringify(text)})`,
    );
  }
  return value;
}

// Matches "$0.15 (0.1275€) /M Tokens", "$0.25 (0.2€)", "$0.15 /M Tokens", or "$0.15".
// Rejects non-token units such as "/1000 Pages", "/Min", "/M Chars", "Free", and "Self-hosted".
function parseUsdPerMillion(raw: string): number | null {
  const text = cleanCell(raw);
  const match = /^\$(\d+(?:\.\d+)?)(?:\s*\([^)]*€\))?(?:\s*\/\s*M\s*Tokens)?$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function isPlaceholder(text: string): boolean {
  return text === "" || text === "-" || text === "—" || text === "–";
}

function sameHeaders(headers: string[], expected: readonly string[]): boolean {
  if (headers.length !== expected.length) return false;
  return expected.every((header, index) => headers[index] === header);
}

function parseTablesBySection(text: string): Table[] {
  const lines = text.split(/\r?\n/);
  const tables: Table[] = [];
  let currentSection: string | null = null;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const headingMatch = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (headingMatch) {
      currentSection = cleanCell(headingMatch[1] ?? "");
      continue;
    }

    const headerCells = splitPipeRow(line);
    if (!headerCells) continue;
    const separator = lines[i + 1] ?? "";
    if (!isSeparatorRow(separator)) continue;

    const headers = headerCells.map((cell) => cleanCell(cell));
    const tableLine = i + 1;
    const rows: Table["rows"] = [];
    i += 2;
    for (; i < lines.length; i++) {
      const rowLine = lines[i] ?? "";
      if (/^\s*(```|~~~)/.test(rowLine)) {
        i -= 1;
        break;
      }
      const cells = splitPipeRow(rowLine);
      if (!cells) {
        i -= 1;
        break;
      }
      if (isSeparatorRow(rowLine)) {
        throw new Error(`${FN}: unexpected separator row at line ${i + 1}`);
      }
      rows.push({ cells, line: i + 1 });
    }
    tables.push({ section: currentSection, headers, rows, line: tableLine });
  }

  return tables;
}

// Splits a markdown pipe row on unescaped `|`. Returns null when the line is not a table row.
function splitPipeRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("|")) return null;

  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "\\" && i + 1 < trimmed.length) {
      current += ch + trimmed[i + 1];
      i += 1;
      continue;
    }
    if (ch === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());

  if (cells[0] === "") cells.shift();
  if (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
  return cells;
}

function isSeparatorRow(line: string): boolean {
  const cells = splitPipeRow(line);
  if (!cells || cells.length === 0) return false;
  return cells.every((cell) => /^:?-+:?$/.test(cell));
}

function cleanCell(raw: string): string {
  const withoutLinks = raw.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const unescaped = withoutLinks.replace(/\\(.)/g, "$1");
  return unescaped.replace(/`([^`]*)`/g, "$1").trim();
}
