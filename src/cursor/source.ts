import path from "node:path";
import { fileURLToPath } from "node:url";
import type { PricingSource } from "../pricing/source.ts";
import { parseCursorPricingMarkdown, type CursorModelRow } from "./parser.ts";

export const cursorSource: PricingSource<CursorModelRow> = {
  id: "cursor",
  displayName: "Grok Build",
  docsUrl: "https://docs.grok.com/build/agents-window/models-and-pricing",
  sourceUrl: "https://docs.grok.com/build/agents-window/models-and-pricing.md",
  format: "markdown",
  outFile: path.join("data", "cursor", "models-pricing.json"),
  notes:
    "Auto-generated from the Grok Build models-and-pricing docs page (markdown). Grok Build is a " +
    "subscription; prices are API list rates in USD per 1M tokens that usage is drawn " +
    "against. Rows come from the per-provider model tables (Grok Build, Anthropic, OpenAI, ...). " +
    "Fast and long-context variants appear as separate rows, matching the source page.",
  parserPath: fileURLToPath(new URL("./parser.ts", import.meta.url)),
  parseExport: "parseCursorPricingMarkdown",
  rowContract:
    "One row per row of every model pricing table (columns Model / Provider / Input / Cache write / " +
    "Cache read / Output / US data residency / Notes); skip the plan table. model: display name with the " +
    'markdown link removed, keeping variant suffixes like "(Fast)" or "500k"; provider: text as shown; ' +
    "priceInput, priceOutput: USD per 1M tokens as numbers; priceCacheWrite, priceCacheRead: number, or null " +
    'for "-"; notes: the Notes cell text, omitted when "-".',
  priceFields: { input: "priceInput", output: "priceOutput" },
  parse: parseCursorPricingMarkdown,
};
