import { expect, test } from "vite-plus/test";
import { findReleases } from "./fetch.ts";
import { parseRelease, SUITES } from "./parse.ts";

const costColumns = SUITES.flatMap((suite) => [suite, `nq_${suite}`, `out_${suite}`]);
const files = {
  table: `model,${SUITES.join(",")}\nexample-1.0,40,60,,70,80`,
  cost: `model,input_price_per_million,output_price_per_million,${costColumns.join(",")}\nexample-1.0,1,5,${SUITES.map(() => "20,10,100000").join(",")}`,
  time: "model,long_agentic,coding,research\nexample-1.0,900,120,",
};

test("splits a suite's total cost into input and output cost per task", () => {
  const [model] = parseRelease(files);
  // $20 over 10 tasks is $2 each; 100k output tokens at $5/1M are $0.50 of it.
  expect(model.suites.coding).toEqual({
    score: 60,
    inputCost: 1.5,
    outputCost: 0.5,
    seconds: 120,
  });
});

test("blank cells are missing results, not zeros", () => {
  const [model] = parseRelease(files);
  expect(model.suites.reasoning).toBeUndefined();
  expect(model.suites.research?.seconds).toBeNull();
});

test("a renamed column fails instead of scoring nothing", () => {
  const table = files.table.replace("coding", "programming");
  expect(() => parseRelease({ ...files, table })).toThrow(/lacks columns: coding/);
});

test("finds release ids newest first and ignores older dated versions", () => {
  expect(findReleases('["20261014","20261216"],["2026-06-25"],"20261014"')).toEqual([
    "20261216",
    "20261014",
  ]);
});
