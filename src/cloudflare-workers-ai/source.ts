import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseWorkersAiPricingMarkdown, type WorkersAiModelRow } from "./parser.ts";

export const cloudflareWorkersAiSource: PricingSource<WorkersAiModelRow> = {
  id: "cloudflare-workers-ai",
  displayName: "Cloudflare Workers AI",
  docsUrl: "https://developers.cloudflare.com/workers-ai/platform/pricing/",
  sourceUrl: "https://developers.cloudflare.com/workers-ai/platform/pricing/index.md",
  format: "markdown",
  outFile: path.join("data", "cloudflare-workers-ai", "models-pricing.json"),
  notes:
    "Auto-generated from the Cloudflare Workers AI pricing page (LLM model pricing table only). " +
    "These are Cloudflare-hosted models, payable with a Workers Paid plan or AI Gateway credits " +
    "(5% fee on credit purchases, not included). Prices are USD per 1M tokens; the free daily " +
    "Neuron allocation is not applied.",
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseWorkersAiPricingMarkdown",
  rowContract:
    'Markdown; one row per row of the pipe table under the "## LLM model pricing" heading. modelId: the ' +
    'full "@cf/..." id; model: its last path segment; priceInput, priceOutput: USD per 1M input/output ' +
    'tokens from the "Price in Tokens" cell; priceCachedRead: USD per 1M cached input tokens, or null ' +
    "when absent.",
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseWorkersAiPricingMarkdown,
};
