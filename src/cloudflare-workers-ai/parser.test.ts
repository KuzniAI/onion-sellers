import { expect, test } from "vite-plus/test";

import { parseWorkersAiPricingMarkdown } from "./parser.ts";

const page = `## LLM model pricing

| Model | Price in Tokens | Price in Neurons |
| --- | --- | --- |
| @cf/zai-org/glm-5.3 | $1.400 per M input tokens <br> $0.260 per M cached input tokens <br> $4.400 per M output tokens | 127273 neurons per M input tokens |

## Embeddings model pricing

| Model | Price in Tokens | Price in Neurons |
| --- | --- | --- |
| @cf/baai/bge-m3 | $0.012 per M input tokens | 1075 neurons per M input tokens |
`;

test("reads only the LLM table", () => {
  expect(parseWorkersAiPricingMarkdown(page)).toEqual([
    {
      modelId: "@cf/zai-org/glm-5.3",
      model: "glm-5.3",
      priceInput: 1.4,
      priceOutput: 4.4,
      priceCachedRead: 0.26,
    },
  ]);
});

test("rejects a row without an output price", () => {
  expect(() => parseWorkersAiPricingMarkdown(page.replace("per M output", "per image"))).toThrow(
    "missing an input or output",
  );
});
