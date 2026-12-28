// Turns the CSV files of one LiveBench release into typed models.
// Data: LiveBench (https://livebench.ai), CC BY 4.0.

export const SUITES = ["long_agentic", "coding", "reasoning", "research", "data_analysis"] as const;
export type Suite = (typeof SUITES)[number];

export interface SuiteResult {
  // 0 to 100.
  score: number;
  // Mean USD per task at LiveBench's list prices, split so each part can be repriced.
  inputCost: number;
  outputCost: number;
  // Mean seconds the model spent per task; null when LiveBench did not record it.
  seconds: number | null;
}

export interface BenchmarkModel {
  id: string;
  listPriceInput: number;
  listPriceOutput: number;
  // A suite is missing while LiveBench is still running it for that model.
  suites: Partial<Record<Suite, SuiteResult>>;
}

type Row = Record<string, string>;

function parseCsv(text: string, required: string[]): Map<string, Row> {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const columns = header.split(",");
  const missing = required.filter((name) => !columns.includes(name));
  if (missing.length > 0) throw new Error(`LiveBench CSV lacks columns: ${missing.join(", ")}`);
  return new Map(
    lines.map((line) => {
      const cells = line.split(",");
      if (cells.length !== columns.length) throw new Error(`Malformed LiveBench row: ${line}`);
      const row = Object.fromEntries(columns.map((name, i) => [name, cells[i]]));
      return [row.model, row];
    }),
  );
}

// Blank cells mean "no data", which must not turn into a score or price of 0.
function numeric(row: Row | undefined, column: string): number | null {
  const cell = row?.[column]?.trim();
  if (!cell) return null;
  const value = Number(cell);
  if (!Number.isFinite(value) || value < 0) throw new Error(`Bad LiveBench ${column}: ${cell}`);
  return value;
}

export function parseRelease(files: {
  table: string;
  cost: string;
  time: string;
}): BenchmarkModel[] {
  const scores = parseCsv(files.table, ["model", ...SUITES]);
  const costs = parseCsv(files.cost, [
    "model",
    "input_price_per_million",
    "output_price_per_million",
    ...SUITES.flatMap((suite) => [suite, `nq_${suite}`, `out_${suite}`]),
  ]);
  const times = parseCsv(files.time, ["model", "long_agentic", "coding", "research"]);

  const models: BenchmarkModel[] = [];
  for (const [id, row] of scores) {
    const cost = costs.get(id);
    const listPriceInput = numeric(cost, "input_price_per_million");
    const listPriceOutput = numeric(cost, "output_price_per_million");
    if (!listPriceInput || !listPriceOutput) continue;

    const suites: BenchmarkModel["suites"] = {};
    for (const suite of SUITES) {
      const score = numeric(row, suite);
      // The cost column is the total for the suite; out_ is mean output tokens per task.
      const total = numeric(cost, suite);
      const tasks = numeric(cost, `nq_${suite}`);
      const outputTokens = numeric(cost, `out_${suite}`);
      if (score == null || !total || !tasks || outputTokens == null) continue;
      const perTask = total / tasks;
      const outputCost = Math.min(perTask, (outputTokens * listPriceOutput) / 1e6);
      suites[suite] = {
        score,
        inputCost: perTask - outputCost,
        outputCost,
        seconds: numeric(times.get(id), suite),
      };
    }
    models.push({ id, listPriceInput, listPriceOutput, suites });
  }
  return models;
}
