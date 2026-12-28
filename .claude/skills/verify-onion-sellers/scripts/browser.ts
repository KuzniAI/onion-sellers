// Minimal headless Chrome driver over the DevTools protocol, with a fresh profile per call.
// Each call loads the page once and runs the steps in order.

import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const CHROME =
  process.env.CHROME_BIN ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TIMEOUT_MS = 20_000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until<T>(what: string, probe: () => Promise<T> | T): Promise<T> {
  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const value = await probe();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}

type Reply = { id?: number; method?: string; result?: any; error?: { message: string } };

async function connect(url: string, onEvent: (message: any) => void) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  const pending = new Map<number, (reply: Reply) => void>();
  let nextId = 0;
  socket.addEventListener("message", (event) => {
    const reply: Reply = JSON.parse(String(event.data));
    if (reply.id === undefined) onEvent(reply);
    else pending.get(reply.id)?.(reply);
  });
  return (method: string, params: object = {}) =>
    new Promise<any>((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, (reply) =>
        reply.error ? reject(new Error(reply.error.message)) : resolve(reply.result),
      );
      socket.send(JSON.stringify({ id, method, params }));
    });
}

export async function drive(
  url: string,
  evidence: string,
  profile: string,
  steps: string[],
): Promise<void> {
  if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}; set CHROME_BIN`);
  rmSync(profile, { recursive: true, force: true });
  const chrome = spawn(
    CHROME,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: "ignore" },
  );
  const errors: string[] = [];
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    const port = await until("Chrome", () =>
      existsSync(portFile) ? readFileSync(portFile, "utf8").split("\n")[0] : "",
    );
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((t: { type: string }) => t.type === "page");
    const send = await connect(page.webSocketDebuggerUrl, (event) => {
      if (event.method === "Runtime.exceptionThrown") {
        errors.push(event.params.exceptionDetails.exception?.description ?? "exception");
      }
    });
    const evaluate = async (expression: string) => {
      const out = await send("Runtime.evaluate", { expression, returnByValue: true });
      if (out.exceptionDetails) throw new Error(out.exceptionDetails.text);
      return out.result.value;
    };
    const viewport = (width: number) =>
      send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 600,
      });
    await send("Runtime.enable");
    await viewport(1280);
    await send("Page.navigate", { url });
    await until("rankings or load error", () =>
      evaluate("Boolean(document.querySelector('#results table, .error'))"),
    );

    for (const step of steps) {
      const [verb, ...rest] = step.split(":");
      const arg = rest.join(":");
      console.log(`> ${step}`);
      if (verb === "click") {
        // A real mouse click at the element's center, so covered or hidden controls fail.
        const point = await evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(arg)});
          if (!el) return null;
          el.scrollIntoView({ block: "center" });
          const box = el.getBoundingClientRect();
          const x = box.x + box.width / 2, y = box.y + box.height / 2;
          return box.width && el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
        })()`);
        if (!point) throw new Error(`nothing clickable at ${arg}`);
        for (const type of ["mousePressed", "mouseReleased"]) {
          await send("Input.dispatchMouseEvent", { type, ...point, button: "left", clickCount: 1 });
        }
      } else if (verb === "select") {
        // Native select popups cannot be clicked headless; set the value and fire change.
        const [selector, value] = arg.split("=");
        const ok = await evaluate(`(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el || ![...el.options].some((o) => o.value === ${JSON.stringify(value)})) return false;
          el.value = ${JSON.stringify(value)};
          el.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        })()`);
        if (!ok) throw new Error(`no option ${value} in ${selector}`);
      } else if (verb === "text") {
        const text = await evaluate(
          `[...document.querySelectorAll(${JSON.stringify(arg)})].filter((e) => e.checkVisibility()).map((e) => e.innerText).join("\\n")`,
        );
        if (!text) throw new Error(`no visible text at ${arg}`);
        console.log(text);
      } else if (verb === "shot") {
        const shot = await send("Page.captureScreenshot", { captureBeyondViewport: true });
        writeFileSync(path.join(evidence, `${arg}.png`), Buffer.from(shot.data, "base64"));
        writeFileSync(path.join(evidence, `${arg}.txt`), await evaluate("document.body.innerText"));
        console.log(`saved ${evidence}/${arg}.png and .txt`);
      } else if (verb === "width") {
        await viewport(Number(arg));
      } else if (verb === "fits") {
        const [page, view] = await evaluate(
          "[document.documentElement.scrollWidth, document.documentElement.clientWidth]",
        );
        if (page > view) throw new Error(`page scrolls sideways: ${page}px in a ${view}px view`);
        console.log(`fits: ${view}px`);
      } else {
        throw new Error(`unknown step ${step}`);
      }
    }
    if (errors.length) throw new Error(`page errors:\n${errors.join("\n")}`);
  } finally {
    chrome.kill();
    await new Promise((resolve) => chrome.once("exit", resolve));
  }
}
