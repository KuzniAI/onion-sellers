// Runs the pipeline: refresh provider pricing, fetch the latest LiveBench release, then
// score models. See README for how broken parsers are repaired locally.

import { fetchLiveBench } from "./livebench/fetch.ts";
import { refreshPricingSource } from "./pricing/refresh.ts";
import { pricingSources } from "./pricing/sources.ts";
import { computeScores } from "./scoring/compute-scores.ts";

const startedAt = Date.now();
const totalSteps = pricingSources.length + 2;
let step = 0;
const logStep = (label: string) =>
  console.log(`${step > 0 ? "\n" : ""}== Step ${++step}/${totalSteps}: ${label} ==`);

try {
  const failedSources: string[] = [];
  for (const source of pricingSources) {
    logStep(`refreshing ${source.displayName} pricing`);
    if (!(await refreshPricingSource(source))) failedSources.push(source.displayName);
  }

  logStep("fetching LiveBench results");
  await fetchLiveBench();

  logStep("scoring models per category");
  await computeScores(startedAt);

  if (failedSources.length > 0) {
    console.error(
      `\nDone with pricing refresh failures (${failedSources.join(", ")}); some pricing data is stale or missing (see errors above).`,
    );
    process.exitCode = 1;
  } else {
    console.log("\nDone. See data/recommendations.json.");
  }
} catch (err) {
  console.error(err);
  process.exit(1);
}
