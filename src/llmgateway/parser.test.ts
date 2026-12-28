import { expect, test } from "vite-plus/test";

import { parseLlmGatewayModelsJson } from "./parser.ts";

const model = (id: string, providers: unknown[]) => ({
  id,
  name: id,
  architecture: { output_modalities: ["text"] },
  providers,
  pricing: { prompt: "0.5e-6", completion: "2e-6", discount: "0.1" },
});

test("applies the discount and skips routers and retired models", () => {
  const text = JSON.stringify({
    data: [
      model("glm-5.3", [{ pricing: {} }]),
      model("auto", [{}]),
      model("old", [{ pricing: {}, deactivated_at: "2026-01-01T00:00:00.000Z" }]),
    ],
  });

  expect(parseLlmGatewayModelsJson(text, Date.parse("2026-12-28"))).toEqual([
    {
      modelId: "glm-5.3",
      model: "glm-5.3",
      priceInput: 0.45,
      priceOutput: 1.8,
      priceCachedRead: null,
    },
  ]);
});
