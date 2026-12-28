// Downloads the latest LiveBench release. LiveBench has no documented API: the release ids
// are listed in the site's script, and each release is a folder of CSV files.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { downloadText } from "../pricing/downloader.ts";
import { parseRelease, SUITES, type BenchmarkModel } from "./parse.ts";

const SITE = "https://livebench.ai";
export const RELEASE_FILE = path.join("data", "livebench", "release.json");
// A release with fewer complete models than this is still being filled in, or misparsed.
const MIN_COMPLETE_MODELS = 20;

export interface Release {
  release: string;
  fetchedAt: string;
  sourceUrl: string;
  license: string;
  models: BenchmarkModel[];
}

export function findReleases(script: string): string[] {
  return [...new Set([...script.matchAll(/"(20\d{6})"/g)].map((match) => match[1]))]
    .sort()
    .reverse();
}

async function download(): Promise<Release> {
  const page = await downloadText(SITE);
  const scriptPath = page.match(/src="([^"]*\/main\.[^"]+\.js)"/)?.[1];
  if (!scriptPath) throw new Error("LiveBench page has no main script");
  const releases = findReleases(await downloadText(new URL(scriptPath, `${SITE}/`).href));
  if (releases.length === 0) throw new Error("LiveBench script lists no releases");

  const release = releases[0];
  const sourceUrl = `${SITE}/data/${release}`;
  const [table, cost, time] = await Promise.all(
    ["table", "cost", "llm_time"].map((name) => downloadText(`${sourceUrl}/${name}.csv`)),
  );
  const models = parseRelease({ table, cost, time });
  const complete = models.filter((model) => SUITES.every((suite) => model.suites[suite]));
  if (complete.length < MIN_COMPLETE_MODELS) {
    throw new Error(`LiveBench ${release} has only ${complete.length} complete models`);
  }
  return {
    release,
    fetchedAt: new Date().toISOString(),
    sourceUrl,
    license: "LiveBench (https://livebench.ai), CC BY 4.0. Costs split into input and output.",
    models,
  };
}

export async function fetchLiveBench(): Promise<void> {
  let release: Release;
  try {
    release = await download();
  } catch (error) {
    // Releases are weeks apart, so the previous copy is still right. The site marks it cached.
    const cached = await readFile(RELEASE_FILE, "utf8").catch(() => null);
    if (!cached) throw error;
    console.warn(`LiveBench download failed; keeping the previous copy. ${String(error)}`);
    return;
  }
  await mkdir(path.dirname(RELEASE_FILE), { recursive: true });
  await writeFile(RELEASE_FILE, JSON.stringify(release, null, 2));
  console.log(`Wrote ${release.models.length} models from LiveBench ${release.release}`);
}
