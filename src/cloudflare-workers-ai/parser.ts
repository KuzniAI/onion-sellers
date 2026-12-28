export type WorkersAiModelRow = {
  modelId: string;
  model: string;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
};

const FN = "parseWorkersAiPricingMarkdown";

export function parseWorkersAiPricingMarkdown(text: string): WorkersAiModelRow[] {
  const section = text.split(/^## /m).find((part) => part.startsWith("LLM model pricing"));
  if (!section) throw new Error(`${FN}: "LLM model pricing" section not found`);

  const lines = section.split("\n").filter((line) => line.startsWith("|"));
  if (!/^\|\s*Model\s*\|\s*Price in Tokens\s*\|/.test(lines[0] ?? "")) {
    throw new Error(`${FN}: expected a "Model | Price in Tokens" table`);
  }

  // Skip the header and separator lines.
  const rows = lines.slice(2).map(parseRow);
  if (rows.length === 0) throw new Error(`${FN}: no model rows found`);
  return rows;
}

function parseRow(line: string): WorkersAiModelRow {
  const [, modelId = "", prices = ""] = line.split("|").map((cell) => cell.trim());
  if (!modelId.startsWith("@")) throw new Error(`${FN}: unexpected model cell "${modelId}"`);

  const price = (unit: string) => {
    const match = prices.match(new RegExp(`\\$(\\d+(?:\\.\\d+)?) per M ${unit} tokens`));
    return match ? Number(match[1]) : null;
  };
  const priceInput = price("input");
  const priceOutput = price("output");
  if (priceInput === null || priceOutput === null) {
    throw new Error(`${FN}: ${modelId} is missing an input or output token price`);
  }

  return {
    modelId,
    model: modelId.slice(modelId.lastIndexOf("/") + 1),
    priceInput,
    priceOutput,
    priceCachedRead: price("cached input"),
  };
}
