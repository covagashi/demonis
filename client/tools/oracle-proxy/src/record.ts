/**
 * Arranque del comando `record` (sprint 01 T1.5), separado del CLI para que un
 * test pueda lanzar el proxy completo en puertos efimeros y cerrarlo.
 */
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULTS, type Endpoint, type OracleProxy, startProxy } from "./proxy";
import { createRecorder, type Recorder } from "./recorder";

const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

export interface RecordOptions {
  name: string;
  loginListen?: Endpoint;
  gameListen?: Endpoint;
  loginTarget?: Endpoint;
  gameTarget?: Endpoint;
  /** Directorio de salida; por defecto <repo>/fixtures/raw. */
  outDir?: string;
  secrets?: readonly string[];
  onConnection?: (channel: "login" | "game", s: string, remote: string) => void;
  onError?: (message: string) => void;
  timestamp?: () => string;
}

export interface RecordHandle {
  proxy: OracleProxy;
  recorder: Recorder;
  outPath: string;
}

function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export async function startRecording(
  opts: RecordOptions,
): Promise<RecordHandle> {
  const outDir = opts.outDir ?? join(REPO_ROOT, "fixtures", "raw");
  const ts = opts.timestamp ?? stamp;
  const outPath = join(outDir, `${ts()}-${opts.name}.jsonl`);
  mkdirSync(dirname(outPath), { recursive: true });
  const recorder = createRecorder(outPath, opts.secrets ?? []);
  const proxy = await startProxy({
    loginListen: opts.loginListen ?? DEFAULTS.loginListen,
    gameListen: opts.gameListen ?? DEFAULTS.gameListen,
    loginTarget: opts.loginTarget ?? DEFAULTS.loginTarget,
    gameTarget: opts.gameTarget ?? DEFAULTS.gameTarget,
    recorder,
    ...(opts.onConnection ? { onConnection: opts.onConnection } : {}),
    ...(opts.onError ? { onError: opts.onError } : {}),
  });
  return { proxy, recorder, outPath };
}
