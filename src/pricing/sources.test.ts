import { expect, test } from "vite-plus/test";

import { pricingSources } from "./sources.ts";

test("providers are listed lexicographically by display name", () => {
  const names = pricingSources.map((source) => source.displayName);
  expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b)));
});
