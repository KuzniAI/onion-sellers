import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseMistralVibePricingMarkdown, type MistralVibeModelRow } from "./parser.ts";

export const mistralVibeSource: PricingSource<MistralVibeModelRow> = {
  id: "mistral-vibe",
  displayName: "Mistral Vibe",
  docsUrl: "https://docs.mistral.ai/inference/pricing",
  sourceUrl: "https://docs.mistral.ai/inference/pricing.md",
  format: "markdown",
  outFile: path.join("data", "mistral-vibe", "models-pricing.json"),
  notes:
    "Auto-generated from Mistral's inference pricing docs page (markdown, linked from " +
    "https://mistral.ai/pricing/). Mistral Vibe plans (Pro $14.99/mo, Max $74.99/mo, " +
    "Team $24.99/user/mo) include fair-usage allowances and allow extending usage with " +
    "pay-as-you-go credits billed at these standard USD per 1M token API rates. Only the " +
    '"Generalist models" table is parsed; OCR, audio, embedding, moderation and time-series ' +
    "models are skipped.",
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseMistralVibePricingMarkdown",
  rowContract:
    'One row per row of the "Generalist models" markdown table (columns Model / Input / ' +
    "Cached input / Output); skip OCR, Audio, Embedding, Moderation and Time series tables. " +
    "model: display name with the markdown link removed; docsSlug: model card slug extracted " +
    'from the link path (e.g. "/models/mistral-5-flash.md" -> "mistral-5-flash") or null; ' +
    "priceInput, priceOutput: standard USD per 1M tokens as numbers (ignoring the EUR amount " +
    'in parentheses and optional "/M Tokens" suffix); priceCachedInput: number, or null for ' +
    '"-", "—" or an empty cell.',
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseMistralVibePricingMarkdown,
};
