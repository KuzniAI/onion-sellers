// Runs the benchmark pipeline: refresh provider pricing, fetch Artificial Analysis
// data, update config/model-mapping.json, then score models. See README for how the
// mapping is maintained and how broken parsers are repaired locally.
// With --prices-only it stops after pricing: the public site may not use Artificial
// Analysis data in any form, so CI must never fetch it or write rankings.

import { mkdir, writeFile } from "node:fs/promises";
import { fetchArtificialAnalysisData } from "./artificial-analysis/fetch.ts";
import { updateModelMapping } from "./mapping/update-mapping.ts";
import { providerStatuses } from "./pricing/manifest.ts";
import { refreshPricingSource } from "./pricing/refresh.ts";
import { pricingSources } from "./pricing/sources.ts";
import { computeScores, loadCandidates } from "./scoring/compute-scores.ts";

const pricesOnly = process.argv.includes("--prices-only");
const startedAt = Date.now();
const totalSteps = pricingSources.length + (pricesOnly ? 0 : 3);
let step = 0;
const logStep = (label: string) =>
  console.log(`${step > 0 ? "\n" : ""}== Step ${++step}/${totalSteps}: ${label} ==`);

try {
  if (!pricesOnly && !process.env.AA_API_KEY) {
    console.error(
      "Missing AA_API_KEY. Copy .env.example to .env and fill it in, or run `npm run prices` for pricing alone.",
    );
    process.exit(1);
  }

  const failedSources: string[] = [];
  for (const source of pricingSources) {
    logStep(`refreshing ${source.displayName} pricing`);
    if (!(await refreshPricingSource(source))) failedSources.push(source.displayName);
  }

  if (pricesOnly) {
    const { timestamps } = await loadCandidates();
    await mkdir("data", { recursive: true });
    await writeFile(
      "data/sources.json",
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          providers: providerStatuses(timestamps, startedAt),
        },
        null,
        2,
      ),
    );
  } else {
    logStep("fetching Artificial Analysis benchmark data");
    await fetchArtificialAnalysisData();

    logStep("updating model mapping");
    await updateModelMapping();

    logStep("scoring models per category");
    await computeScores(startedAt);
  }

  if (failedSources.length > 0) {
    console.error(
      `\nDone with pricing refresh failures (${failedSources.join(", ")}); some pricing data is stale or missing (see errors above).`,
    );
    process.exitCode = 1;
  } else {
    console.log(`\nDone. See data/${pricesOnly ? "sources" : "recommendations"}.json.`);
  }
} catch (err) {
  console.error(err);
  process.exit(1);
}
