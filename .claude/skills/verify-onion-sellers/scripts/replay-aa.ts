// Preloaded into the pipeline: answers Artificial Analysis requests from the seeded data file,
// so verification spends none of the shared quota. Every other request goes to the network.

import { readFileSync } from "node:fs";

const realFetch = globalThis.fetch;
const cached = JSON.parse(readFileSync("data/artificial-analysis/language-models.json", "utf8"));

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "artificialanalysis.ai") return realFetch(input, init);
  console.log(`[verify] replaying ${url.pathname} from cache dated ${cached.fetchedAt}`);
  return Response.json({
    tier: cached.tier,
    intelligence_index_version: cached.intelligenceIndexVersion,
    data: cached.models,
    pagination: { has_more: false },
  });
};
