// Verification harness for onion-sellers. Runs the real pipeline and site from a throwaway
// copy of the working tree, so a run never touches data/ or .env.
// Usage: node .claude/skills/verify-onion-sellers/scripts/verify.ts <command>
//   launch                  create a run directory, run the pipeline in it, serve the site
//   pipeline <run>          re-copy the working tree and run the pipeline again
//   doctor <run>            read-only check that the run is worth driving
//   drive <run> <step>...   drive the ratings page in headless Chrome (see SKILL.md for steps)
//   drive-prices <run> <step>...   the same for the price list
//   cleanup <run>           stop the server and delete the run directory (evidence stays)

import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { drive } from "./browser.ts";

const SCRIPTS = import.meta.dirname;
const REPO = path.resolve(SCRIPTS, "../../../..");
const PREFIX = "onion-verify-";

type State = { pid: number; port: number; evidence: string };

const readState = (run: string): State =>
  JSON.parse(readFileSync(path.join(run, "state.json"), "utf8"));

function syncTree(run: string): void {
  for (const entry of ["src", "config", "site", "package.json"]) {
    rmSync(path.join(run, entry), { recursive: true, force: true });
    cpSync(path.join(REPO, entry), path.join(run, entry), { recursive: true });
  }
}

// Previous pricing and LiveBench data, as the daily workflow seeds it.
function seedData(run: string): string {
  const local = path.join(REPO, "data");
  const target = path.join(run, "data");
  if (existsSync(path.join(local, "livebench", "release.json"))) {
    cpSync(local, target, {
      recursive: true,
      filter: (file) => !/verify-evidence|artificial-analysis/.test(file),
    });
    return "checkout data/";
  }
  mkdirSync(target, { recursive: true });
  const archive = execFileSync("git", ["-C", REPO, "archive", "origin/data:latest"], {
    maxBuffer: 256 * 1024 * 1024,
  });
  execFileSync("tar", ["-x", "-C", target], { input: archive });
  return "origin/data latest/";
}

function pipeline(run: string): number {
  const { evidence } = readState(run);
  syncTree(run);
  // No --env-file: .env may enable parser repair.
  const result = spawnSync(process.execPath, ["src/index.ts"], {
    cwd: run,
    encoding: "utf8",
    env: { PATH: process.env.PATH, PARSER_REPAIR: "0", CI: "1" },
  });
  const log = `${result.stdout}${result.stderr}`;
  writeFileSync(path.join(evidence, "pipeline.log"), `${log}\nexit code ${result.status}\n`);
  for (const file of ["data/recommendations.json", "data/sources.json"]) {
    if (existsSync(path.join(run, file))) {
      cpSync(path.join(run, file), path.join(evidence, path.basename(file)));
    }
  }
  console.log(log.trimEnd().split("\n").slice(-6).join("\n"));
  console.log(`pipeline exit code ${result.status}; full log: ${evidence}/pipeline.log`);
  return result.status ?? 1;
}

function serve(run: string): void {
  const types: Record<string, string> = { ".html": "text/html", ".json": "application/json" };
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (url === "/__run") return void res.end(run);
    // Same layout as .github/workflows/pages.yml.
    const file =
      url === "/" || url === "/prices.html"
        ? path.join(run, "site", url === "/" ? "index.html" : "prices.html")
        : url === "/categories.json"
          ? path.join(run, "config/categories.json")
          : url.startsWith("/data/")
            ? path.join(run, path.normalize(url))
            : null;
    if (!file || !existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { "content-type": types[path.extname(file)] ?? "text/plain" });
    res.end(readFileSync(file));
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    if (address && typeof address === "object") process.send?.(address.port);
    process.disconnect?.();
  });
}

async function launch(): Promise<void> {
  const run = mkdtempSync(path.join(process.env.VERIFY_RUN_ROOT ?? tmpdir(), PREFIX));
  const evidence = path.join(REPO, "data/verify-evidence", path.basename(run));
  mkdirSync(evidence, { recursive: true });
  syncTree(run);
  symlinkSync(path.join(REPO, "node_modules"), path.join(run, "node_modules"));
  console.log(`seeded from ${seedData(run)}`);

  const child = spawn(process.execPath, [import.meta.filename, "serve", run], {
    detached: true,
    stdio: ["ignore", "ignore", "inherit", "ipc"],
  });
  const port = await new Promise<number>((resolve, reject) => {
    child.once("message", (message) => resolve(Number(message)));
    child.once("exit", (code) => reject(new Error(`server exited with ${code}`)));
  });
  child.unref();
  writeFileSync(path.join(run, "state.json"), JSON.stringify({ pid: child.pid, port, evidence }));

  process.exitCode = pipeline(run);
  console.log(`\nRUN=${run}\nURL=http://127.0.0.1:${port}/\nEVIDENCE=${evidence}`);
}

async function doctor(run: string): Promise<void> {
  const { port } = readState(run);
  const failures: string[] = [];
  const owner = await fetch(`http://127.0.0.1:${port}/__run`)
    .then((res) => res.text())
    .catch(() => null);
  if (owner !== run) failures.push(`port ${port} is not served by this run`);
  for (const file of [
    "site/index.html",
    "site/prices.html",
    "config/categories.json",
    "src/index.ts",
  ]) {
    if (
      readFileSync(path.join(run, file), "utf8") !== readFileSync(path.join(REPO, file), "utf8")
    ) {
      failures.push(`${file} differs from the working tree; run "pipeline" again`);
    }
  }
  if (!existsSync(path.join(run, "data/recommendations.json"))) {
    failures.push("no data/recommendations.json; read pipeline.log");
  }
  console.log(failures.length ? `NOT OK\n${failures.join("\n")}` : "OK");
  process.exitCode = failures.length ? 1 : 0;
}

function cleanup(run: string): void {
  if (!path.basename(run).startsWith(PREFIX)) throw new Error(`not a verify run: ${run}`);
  const { pid, evidence } = readState(run);
  // The pid may have been reused; only signal our own server.
  const command = spawnSync("ps", ["-o", "command=", "-p", String(pid)], { encoding: "utf8" });
  if (command.stdout.includes(`serve ${run}`)) process.kill(pid);
  rmSync(run, { recursive: true, force: true });
  console.log(`removed ${run}; evidence kept in ${evidence}`);
}

const [command, target, ...steps] = process.argv.slice(2);
const run = target ? path.resolve(target) : "";

if (command === "launch") await launch();
else if (command === "serve" && run) serve(run);
else if (command === "pipeline" && run) process.exitCode = pipeline(run);
else if (command === "doctor" && run) await doctor(run);
else if (command === "cleanup" && run) cleanup(run);
else if ((command === "drive" || command === "drive-prices") && run) {
  const { port, evidence } = readState(run);
  const page = command === "drive" ? "" : "prices.html";
  await drive(`http://127.0.0.1:${port}/${page}`, evidence, path.join(run, "chrome"), steps);
} else {
  console.error(
    "usage: verify.ts launch | pipeline|doctor|drive|drive-prices|cleanup <run> [step...]",
  );
  process.exitCode = 2;
}
