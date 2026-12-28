import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseLlmGatewayModelsJson, type LlmGatewayModelRow } from "./parser.ts";

export const llmGatewaySource: PricingSource<LlmGatewayModelRow> = {
  id: "llmgateway",
  displayName: "LLM Gateway",
  docsUrl: "https://llmgateway.io/models",
  sourceUrl: "https://api.llmgateway.io/v1/models",
  format: "json",
  outFile: path.join("data", "llmgateway", "models-pricing.json"),
  notes:
    "Auto-generated from the LLM Gateway /v1/models JSON endpoint. Prices are USD per 1M tokens " +
    "from the cheapest provider per model, after its discount; routing may pick a pricier one. " +
    "Time-of-day peak rates and higher context tiers are not included. Neither the 5% " +
    "pay-as-you-go platform fee nor the DevPass subscription allowance is applied.",
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseLlmGatewayModelsJson",
  rowContract:
    'JSON {data:[...]}; one row per entry of data whose architecture.output_modalities includes "text" and ' +
    "that has a provider with pricing and no past deactivated_at (this skips the auto/custom routers and " +
    "retired models). modelId: entry id; model: entry name; priceInput, priceOutput: top-level " +
    "pricing.prompt / pricing.completion (strings, USD per token) x (1 - pricing.discount) x 1,000,000, " +
    "rounded to avoid float noise; priceCachedRead: pricing.input_cache_read converted the same way, or " +
    "null when absent.",
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseLlmGatewayModelsJson,
};
