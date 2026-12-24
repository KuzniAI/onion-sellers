import { expect, test } from "vite-plus/test";

import { parseMistralVibePricingMarkdown } from "./parser.ts";

const SAMPLE_MARKDOWN = `# Pricing

Source: /inference/pricing

> Pricing for Mistral models, organized by family.

## Generalist models

Text and multimodal models for broad reasoning, coding, tool use, and agentic tasks.

| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [Mistral 5 Nano](/models/mistral-5-nano.md) | $0.105 (0.0892€) /M Tokens | $0.0125 (0.0106€) /M Tokens | $0.3 (0.255€) /M Tokens |
| [Mistral 5 Flash](/models/mistral-5-flash.md) | $0.21 (0.1785€) /M Tokens | $0.025 (0.0213€) /M Tokens | $0.6 (0.51€) /M Tokens |
| [GLM-5.4](/models/zai-glm-5-4.md) | $1.4 (1.19€) /M Tokens | $0.18 (0.153€) /M Tokens | $4.4 (3.74€) /M Tokens |
| [Mistral Small 4](/models/mistral-small-4-0-26-03.md) | $0.15 (0.1275€) /M Tokens | - | $0.6 (0.51€) /M Tokens |
| [Mistral 7B](/models/mistral-7b.md) | $0.25 (0.2€) | - | $0.25 (0.2€) |

## OCR Models

| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [OCR 4.1](/models/ocr-4-1.md) | $4 (3.4€) /1000 Pages | - | - |

## Audio models

| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [Voxtral Mini Transcribe 3.1](/models/voxtral-mini-transcribe-3-1.md) | $0.0035 (0.003€) /Min | - | - |

## Moderation and safety models

| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [Mistral Moderation 2](/models/mistral-moderation-26-03.md) | Free | Free | Free |
`;

test("parses generalist models table and ignores non-generalist sections", () => {
  expect(parseMistralVibePricingMarkdown(SAMPLE_MARKDOWN)).toEqual([
    {
      model: "Mistral 5 Nano",
      docsSlug: "mistral-5-nano",
      priceInput: 0.105,
      priceCachedInput: 0.0125,
      priceOutput: 0.3,
    },
    {
      model: "Mistral 5 Flash",
      docsSlug: "mistral-5-flash",
      priceInput: 0.21,
      priceCachedInput: 0.025,
      priceOutput: 0.6,
    },
    {
      model: "GLM-5.4",
      docsSlug: "zai-glm-5-4",
      priceInput: 1.4,
      priceCachedInput: 0.18,
      priceOutput: 4.4,
    },
    {
      model: "Mistral Small 4",
      docsSlug: "mistral-small-4-0-26-03",
      priceInput: 0.15,
      priceCachedInput: null,
      priceOutput: 0.6,
    },
    {
      model: "Mistral 7B",
      docsSlug: "mistral-7b",
      priceInput: 0.25,
      priceCachedInput: null,
      priceOutput: 0.25,
    },
  ]);
});

test("rejects missing table, non-token units, duplicate models, and empty generalist table", () => {
  expect(() =>
    parseMistralVibePricingMarkdown(`## OCR Models
| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [OCR 4.1](/models/ocr-4-1.md) | $4 (3.4€) /1000 Pages | - | - |
`),
  ).toThrow(/"Generalist models" pricing table .* not found/);

  expect(() =>
    parseMistralVibePricingMarkdown(`## Generalist models
| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [Bad Unit](/models/bad.md) | $4 (3.4€) /1000 Pages | - | $1 (0.85€) /M Tokens |
`),
  ).toThrow(/Input is not a USD per 1M tokens price/);

  expect(() =>
    parseMistralVibePricingMarkdown(`## Generalist models
| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
| [Mistral 5 Nano](/models/mistral-5-nano.md) | $0.105 (0.0892€) /M Tokens | - | $0.3 (0.255€) /M Tokens |
| [Mistral 5 Nano](/models/mistral-5-nano.md) | $0.105 (0.0892€) /M Tokens | - | $0.3 (0.255€) /M Tokens |
`),
  ).toThrow(/duplicate model "Mistral 5 Nano"/);

  expect(() =>
    parseMistralVibePricingMarkdown(`## Generalist models
| Model | Input | Cached input | Output |
| --- | --- | --- | --- |
`),
  ).toThrow(/has no rows/);
});
