import { expect, test } from "vite-plus/test";

import { parseVercelModelsJson } from "./parser.ts";

const model = (id: string, type = "language") => ({
  id,
  name: id,
  type,
  pricing: { input: "0.000002", output: "0.00001", input_cache_read: "0.0000001" },
});

test("converts to per-million prices and skips batch and non-language entries", () => {
  const text = JSON.stringify({
    data: [model("a/b"), model("a/b-batch"), model("a/embed", "embedding")],
  });

  expect(parseVercelModelsJson(text)).toEqual([
    {
      modelId: "a/b",
      model: "a/b",
      priceInput: 2,
      priceOutput: 10,
      priceCachedRead: 0.1,
      priceCachedWrite: null,
    },
  ]);
});
