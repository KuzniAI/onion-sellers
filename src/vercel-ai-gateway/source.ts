import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseVercelModelsJson, type VercelModelRow } from "./parser.ts";

export const vercelAiGatewaySource: PricingSource<VercelModelRow> = {
  id: "vercel-ai-gateway",
  displayName: "Vercel AI Gateway",
  docsUrl: "https://vercel.com/ai-gateway/models",
  sourceUrl: "https://ai-gateway.vercel.sh/v1/models",
  format: "json",
  outFile: path.join("data", "vercel-ai-gateway", "models-pricing.json"),
  notes:
    "Auto-generated from the Vercel AI Gateway /v1/models JSON endpoint. Pay-as-you-go; prices are " +
    "USD per 1M tokens at the base context tier. Batch API variants are skipped, and regional and " +
    "service-tier rates are not included.",
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseVercelModelsJson",
  rowContract:
    'JSON {data:[...]}; one row per entry of data with type "language" that has pricing.input and ' +
    'pricing.output (skips the auto router) and whose id does not end in "-batch". modelId: entry id; ' +
    "model: entry name; priceInput, priceOutput: pricing.input / pricing.output (strings, USD per token) x " +
    "1,000,000, rounded to avoid float noise; priceCachedRead, priceCachedWrite: pricing.input_cache_read / " +
    "input_cache_write converted the same way, or null when absent.",
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseVercelModelsJson,
};
