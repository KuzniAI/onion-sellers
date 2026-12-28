export type LlmGatewayModelRow = {
  modelId: string;
  model: string;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
};

const FN = "parseLlmGatewayModelsJson";

export function parseLlmGatewayModelsJson(text: string, now = Date.now()): LlmGatewayModelRow[] {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed) || !Array.isArray(parsed.data)) {
    throw new Error(`${FN}: expected {data:[...]}`);
  }

  const rows = parsed.data.flatMap((entry: unknown, index): LlmGatewayModelRow[] => {
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.name !== "string" ||
      !isRecord(entry.architecture) ||
      !Array.isArray(entry.architecture.output_modalities) ||
      !Array.isArray(entry.providers)
    ) {
      throw new Error(`${FN}: data[${index}] is missing id, name, architecture or providers`);
    }
    if (!entry.architecture.output_modalities.includes("text")) return [];

    // The routers ("auto", "custom") have no provider pricing; retired models have no
    // provider left that isn't deactivated.
    const served = entry.providers.some(
      (p: unknown) =>
        isRecord(p) &&
        p.pricing !== undefined &&
        !(typeof p.deactivated_at === "string" && Date.parse(p.deactivated_at) <= now),
    );
    if (!served) return [];

    const where = `${FN}: ${entry.id} pricing`;
    const pricing = entry.pricing;
    if (!isRecord(pricing)) throw new Error(`${where} is missing`);
    const discount = pricing.discount === undefined ? 0 : Number(pricing.discount);
    if (!(discount >= 0 && discount <= 1)) throw new Error(`${where}.discount is not in [0, 1]`);

    const perMillion = (field: string) => {
      const value = pricing[field];
      const price = typeof value === "string" && value !== "" ? Number(value) : NaN;
      if (!(price >= 0)) throw new Error(`${where}.${field} is not a non-negative price string`);
      return Number((price * (1 - discount) * 1_000_000).toPrecision(12));
    };

    return [
      {
        modelId: entry.id,
        model: entry.name,
        priceInput: perMillion("prompt"),
        priceOutput: perMillion("completion"),
        priceCachedRead:
          pricing.input_cache_read === undefined ? null : perMillion("input_cache_read"),
      },
    ];
  });

  if (rows.length === 0) throw new Error(`${FN}: no text model rows found`);
  return rows;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
