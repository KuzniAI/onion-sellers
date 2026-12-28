import { pricingSources } from "./sources.ts";

export function sourceStatus(fetchedAt: string | undefined, startedAt: number) {
  if (!fetchedAt || !Number.isFinite(Date.parse(fetchedAt)))
    return { fetchedAt: null, status: "unavailable" };
  return { fetchedAt, status: Date.parse(fetchedAt) >= startedAt ? "refreshed" : "cached" };
}

export function providerStatuses(timestamps: Map<string, string>, startedAt: number) {
  return pricingSources.map(({ id, displayName, docsUrl }) => ({
    id,
    name: displayName,
    docs: docsUrl,
    ...sourceStatus(timestamps.get(id), startedAt),
  }));
}
