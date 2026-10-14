import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";

const TSX_IMPORT = pathToFileURL(
  createRequire(import.meta.url).resolve("tsx"),
).href;

interface PoolMsg {
  i: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

/**
 * Pool de workers con worker_threads. `workerModule` es la ruta absoluta de un
 * módulo TypeScript que exporta `run(item)` (los workers cargan TS con
 * `execArgv: ["--import", "tsx"]`). Devuelve los resultados en el orden de
 * `items`, sea cual sea `jobs`.
 */
export function runPool<I, O>(
  items: I[],
  workerModule: string,
  jobs: number,
  onResult?: (index: number, result: O) => void,
): Promise<O[]> {
  const results: O[] = new Array(items.length);
  if (items.length === 0) return Promise.resolve(results);
  const nWorkers = Math.max(1, Math.min(jobs, items.length));
  let next = 0;
  let done = 0;
  let settled = false;
  return new Promise<O[]>((resolve, reject) => {
    const workers: Worker[] = [];
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      for (const w of workers) void w.terminate();
      if (err === undefined) resolve(results);
      else reject(err instanceof Error ? err : new Error(String(err)));
    };
    for (let w = 0; w < nWorkers; w++) {
      const worker = new Worker(new URL("./pool-worker.ts", import.meta.url), {
        execArgv: ["--import", TSX_IMPORT],
        workerData: { module: workerModule },
      });
      workers.push(worker);
      const offer = () => {
        if (next < items.length && !settled) {
          worker.postMessage({ i: next, item: items[next] });
          next += 1;
        }
      };
      worker.on("message", (msg: PoolMsg) => {
        if (!msg.ok) {
          finish(new Error(msg.error ?? "worker error"));
          return;
        }
        results[msg.i] = msg.result as O;
        onResult?.(msg.i, msg.result as O);
        done += 1;
        if (done === items.length) finish();
        else offer();
      });
      worker.on("error", (err) => finish(err));
      worker.on("exit", (code) => {
        if (code !== 0) finish(new Error(`worker exited with code ${code}`));
      });
      offer();
    }
  });
}
