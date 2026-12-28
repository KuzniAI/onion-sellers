// Verification harness for onion-sellers. Runs the real pipeline and site from a throwaway
// copy of the working tree, so a run never touches data/, config/model-mapping.json or .env.
// Usage: node .claude/skills/verify-onion-sellers/scripts/verify.ts <command>
//   launch                  create a run directory, run the pipeline in it, serve the site
//   pipeline <run>          re-copy the working tree and run the pipeline again
//   doctor <run>            read-only check that the run is worth driving
//   drive <run> <step>...   drive the public price page in headless Chrome (see SKILL.md)
//   drive-rankings <run> <step>...   the same for the local rankings page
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

const benchmarks = (root: string) =>
  path.join(root, "data", "artificial-analysis", "language-models.json");

// Previous pricing, plus benchmark data when the checkout has it. Benchmarks are never taken
// from origin/data: CI uploads evidence publicly, and that data may not be redistributed.
function seedData(run: string): string {
  const local = path.join(REPO, "data");
  const target = path.join(run, "data");
  if (existsSync(benchmarks(REPO))) {
    cpSync(local, target, {
      recursive: true,
      filter: (file) => !file.includes("verify-evidence"),
    });
    return "checkout data/";
  }
  mkdirSync(target, { recursive: true });
  const archive = execFileSync("git", ["-C", REPO, "archive", "origin/data:latest"], {
    maxBuffer: 256 * 1024 * 1024,
  });
  execFileSync("tar", ["-x", "-C", target], { input: archive });
  rmSync(path.join(target, "artificial-analysis"), { recursive: true, force: true });
  rmSync(path.join(target, "recommendations.json"), { force: true });
  return "origin/data latest/";
}

function pipeline(run: string): number {
  const { evidence } = readState(run);
  syncTree(run);
  // No --env-file: .env may enable parser repair, and the real AA key must not be spent.
  const args = existsSync(benchmarks(run))
    ? ["--import", path.join(SCRIPTS, "replay-aa.ts"), "src/index.ts"]
    : ["src/index.ts", "--prices-only"];
  const result = spawnSync(process.execPath, args, {
    cwd: run,
    encoding: "utf8",
    env: { PATH: process.env.PATH, AA_API_KEY: "verify-replay", PARSER_REPAIR: "0", CI: "1" },
  });
  const log = `${result.stdout}${result.stderr}`;
  writeFileSync(path.join(evidence, "pipeline.log"), `${log}\nexit code ${result.status}\n`);
  for (const file of ["data/recommendations.json", "data/sources.json"]) {
    if (existsSync(path.join(run, file))) {
      cpSync(path.join(run, file), path.join(evidence, path.basename(file)));
    }
  }
  cpSync(path.join(run, "config/model-mapping.json"), path.join(evidence, "model-mapping.json"));
  console.log(log.trimEnd().split("\n").slice(-6).join("\n"));
  console.log(`pipeline exit code ${result.status}; full log: ${evidence}/pipeline.log`);
  return result.status ?? 1;
}

function serve(run: string): void {
  const types: Record<string, string> = { ".html": "text/html", ".json": "application/json" };
  const server = createServer((req, res) => {
    const url = decodeURIComponent((req.url ?? "/").split("?")[0]);
    if (url === "/__run") return void res.end(run);
    // Same layout as .github/workflows/pages.yml, plus the local-only rankings page.
    const file =
      url === "/" || url === "/rankings.html"
        ? path.join(run, "site", url === "/" ? "index.html" : "rankings.html")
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
    "site/rankings.html",
    "config/categories.json",
    "src/index.ts",
  ]) {
    if (
      readFileSync(path.join(run, file), "utf8") !== readFileSync(path.join(REPO, file), "utf8")
    ) {
      failures.push(`${file} differs from the working tree; run "pipeline" again`);
    }
  }
  const output = existsSync(benchmarks(run)) ? "data/recommendations.json" : "data/sources.json";
  if (!existsSync(path.join(run, output))) failures.push(`no ${output}; read pipeline.log`);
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
else if ((command === "drive" || command === "drive-rankings") && run) {
  const { port, evidence } = readState(run);
  const page = command === "drive" ? "" : "rankings.html";
  await drive(`http://127.0.0.1:${port}/${page}`, evidence, path.join(run, "chrome"), steps);
} else {
  console.error(
    "usage: verify.ts launch | pipeline|doctor|drive|drive-rankings|cleanup <run> [step...]",
  );
  process.exitCode = 2;
}
