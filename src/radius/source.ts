import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseRadiusPricingJson, type RadiusModelRow } from "./parser.ts";

export const radiusSource: PricingSource<RadiusModelRow> = {
  id: "radius",
  displayName: "Radius",
  docsUrl: "https://radius.earendil.com/pricing",
  sourceUrl: "https://radius.earendil.com/v1/model-pricing",
  format: "json",
  outFile: path.join("data", "radius", "models-pricing.json"),
  notes:
    "Auto-generated from the Radius /v1/model-pricing JSON endpoint (linked from " +
    "https://radius.earendil.com/pricing). Prices are USD per 1M tokens charged against " +
    "Radius membership or pay-as-you-go inference credits; active promotional discounts are " +
    "reflected in cost and noted. Free models have 0 prices and are not scored. " +
    'Context-threshold variants (e.g. "(≤ 272K tokens)") appear as separate rows.',
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseRadiusPricingJson",
  rowContract:
    'JSON {ok:true, currency:"USD", models:[...]}; one row per chat model entry (skip non-chat ' +
    "types like image and classifier), expanding cost.tiers into separate rows with threshold " +
    'suffixes such as "(≤ 272K tokens)" and "(> 272K tokens)". modelId: entry id; model: entry name ' +
    "(with tier suffix when tiered); lab: entry lab; free: entry free boolean; priceInput, priceOutput: " +
    "USD per 1M tokens as numbers (already discounted when discount is present); priceCachedRead, " +
    "priceCachedWrite: number or null when absent; usedForTraining, maxRetentionDays: from data_policy " +
    "or null when absent; notes: optional text (e.g. discount details).",
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseRadiusPricingJson,
};
