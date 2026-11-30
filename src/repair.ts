// Refreshes one pricing source and, when its parser throws, runs the Pi repair loop on it,
// without the rest of the pipeline. Usage: npm run repair -- <source-id> [--attempts N] [--force]

import { parseArgs } from "node:util";
import { refreshPricingSource } from "./pricing/refresh.ts";
import { pricingSources } from "./pricing/sources.ts";

const ids = pricingSources.map((source) => source.id).join(", ");
const usage = `Usage: npm run repair -- <source-id> [--attempts N] [--force]\nSources: ${ids}`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    attempts: { type: "string", default: "3" },
    force: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  console.log(usage);
  process.exit(0);
}

const source = pricingSources.find((candidate) => candidate.id === positionals[0]);
const maxAttempts = Number(values.attempts);
if (positionals.length !== 1 || !source || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
  console.error(usage);
  process.exit(2);
}

// Running this command is the opt-in; the CI and nested-session guards in repair-parser.ts
// still apply.
if (!process.env.PARSER_REPAIR) process.env.PARSER_REPAIR = "1";

const ok = await refreshPricingSource(source, { maxAttempts, forceRepair: values.force });
process.exit(ok ? 0 : 1);
