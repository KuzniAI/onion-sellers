export type VercelModelRow = {
  modelId: string;
  model: string;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
  priceCachedWrite: number | null;
};

const FN = "parseVercelModelsJson";

export function parseVercelModelsJson(text: string): VercelModelRow[] {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || !Array.isArray(parsed.data)) {
    throw new Error(`${FN}: expected {data:[...]}`);
  }

  const rows = parsed.data.flatMap((entry: unknown, index): VercelModelRow[] => {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.name !== "string") {
      throw new Error(`${FN}: data[${index}] is missing id or name`);
    }
    // Batch variants are asynchronous and half price. Scoring drops "(Batch)" from the name
    // and keeps the cheapest row, so they would pass for the interactive price.
    if (entry.type !== "language" || entry.id.endsWith("-batch")) return [];

    const pricing = entry.pricing;
    // The auto router has no price of its own.
    if (!isRecord(pricing) || pricing.input === undefined || pricing.output === undefined) {
      return [];
    }

    const perMillion = (field: string) => {
      const value = pricing[field];
      const price = typeof value === "string" && value !== "" ? Number(value) : NaN;
      if (!(price >= 0)) {
        throw new Error(`${FN}: ${entry.id as string} pricing.${field} is not a price string`);
      }
      return Number((price * 1_000_000).toPrecision(12));
    };
    const optional = (field: string) => (pricing[field] === undefined ? null : perMillion(field));

    return [
      {
        modelId: entry.id,
        model: entry.name,
        priceInput: perMillion("input"),
        priceOutput: perMillion("output"),
        priceCachedRead: optional("input_cache_read"),
        priceCachedWrite: optional("input_cache_write"),
      },
    ];
  });

  if (rows.length === 0) throw new Error(`${FN}: no language model rows found`);
  return rows;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
