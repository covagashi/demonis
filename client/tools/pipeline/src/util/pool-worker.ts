import { pathToFileURL } from "node:url";
import { parentPort, workerData } from "node:worker_threads";

type JobModule = {
  run?: (item: unknown) => unknown;
  default?: (item: unknown) => unknown;
};

const { module: modPath } = workerData as { module: string };
const mod = (await import(pathToFileURL(modPath).href)) as JobModule;
const run = mod.run ?? mod.default;
if (!run) {
  throw new Error(`worker module ${modPath} does not export run()`);
}

parentPort?.on("message", async (msg: { i: number; item: unknown }) => {
  try {
    const result = await run(msg.item);
    parentPort?.postMessage({ i: msg.i, ok: true, result });
  } catch (e) {
    parentPort?.postMessage({
      i: msg.i,
      ok: false,
      error: e instanceof Error ? (e.stack ?? e.message) : String(e),
    });
  }
});
