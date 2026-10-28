import { type ChildProcess, spawn } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  manifestVersionOf,
  sha1Hex,
  stableStringify,
} from "../../../src/main/assets/manifestHash";

/** Raíz de `client/` (apps/desktop/test/main/assets -> cinco niveles arriba). */
export const CLIENT_ROOT = fileURLToPath(
  new URL("../../../../../", import.meta.url),
);
const RELEASE_CLI = join(CLIENT_ROOT, "tools/release/src/cli.ts");

export async function tempDir(name: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `dc-dl-${name}-`));
}

export function removeDir(dir: string): Promise<void> {
  return rm(dir, { recursive: true, force: true });
}

async function put(path: string, content: string | Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

export interface RemoteSpec {
  files: Record<string, string>;
  channel?: string;
  minApp?: string;
  pipelineVersion?: string;
  /** Sin `sizes.json`: obliga a la descarga a usar `HEAD`. */
  noSizes?: boolean;
  /** Cambia el manifiesto antes de calcular su `sha1` (para manifiestos corruptos). */
  mutateManifest?: (manifest: Record<string, unknown>) => void;
  /** Sustituye el `manifestSha1` del canal. */
  channelManifestSha1?: string;
}

export interface RemoteInfo {
  version: string;
  /** `sha1` por ruta. */
  shas: Record<string, string>;
}

/** Escribe en `base` la disposición remota de `tools/release` (sin pasar por `publish`). */
export async function writeRemote(
  base: string,
  spec: RemoteSpec,
): Promise<RemoteInfo> {
  const shas: Record<string, string> = {};
  const sizes: Record<string, number> = {};
  for (const [path, content] of Object.entries(spec.files)) {
    const bytes = Buffer.from(content);
    const sha = sha1Hex(bytes);
    shas[path] = sha;
    sizes[sha] = bytes.byteLength;
    await put(join(base, "assets/objects", sha.slice(0, 2), sha), bytes);
  }
  const version = manifestVersionOf(shas);
  const manifest: Record<string, unknown> = {
    files: shas,
    pipelineVersion: spec.pipelineVersion ?? "0.1.0",
    scales: [1],
    sources: {},
    version,
  };
  spec.mutateManifest?.(manifest);
  const text = stableStringify(manifest);
  await put(join(base, "assets/manifests", `${version}.json`), text);
  if (spec.noSizes !== true) {
    const ordered = Object.fromEntries(Object.entries(sizes).sort());
    await put(
      join(base, "assets/manifests", `${version}.sizes.json`),
      stableStringify(ordered),
    );
  }
  const channel = {
    version,
    manifestSha1: spec.channelManifestSha1 ?? sha1Hex(text),
    totalBytes: Object.values(sizes).reduce((a, b) => a + b, 0),
    fileCount: Object.keys(shas).length,
    minApp: spec.minApp ?? "0.0.0",
    pipelineVersion: spec.pipelineVersion ?? "0.1.0",
  };
  await put(
    join(base, "assets/channels", `${spec.channel ?? "stable"}.json`),
    JSON.stringify(channel),
  );
  return { version, shas };
}

export interface ReleaseServer {
  url: string;
  child: ChildProcess;
  stats(): Promise<Record<string, number>>;
  close(): Promise<void>;
}

/** Lanza `tools/release serve` (CLI real de T4) como proceso hijo en un puerto libre. */
export async function startReleaseServer(
  dir: string,
  extra: string[] = [],
): Promise<ReleaseServer> {
  const child = spawn(
    process.execPath,
    [
      "--import",
      "tsx",
      RELEASE_CLI,
      "serve",
      "--dir",
      dir,
      "--port",
      "0",
      ...extra,
    ],
    { cwd: CLIENT_ROOT, stdio: ["ignore", "pipe", "pipe"] },
  );
  const url = await new Promise<string>((resolve, reject) => {
    let out = "";
    const timer = setTimeout(
      () => reject(new Error(`serve no arrancó: ${out}`)),
      20_000,
    );
    child.stdout?.on("data", (chunk: Buffer) => {
      out += chunk.toString();
      const m = /(http:\/\/127\.0\.0\.1:\d+)/.exec(out);
      if (m?.[1] !== undefined) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      out += chunk.toString();
    });
    child.once("exit", () => reject(new Error(`serve terminó: ${out}`)));
  });
  return {
    url,
    child,
    async stats() {
      const res = await fetch(`${url}/_stats`);
      return (await res.json()) as Record<string, number>;
    },
    async close() {
      child.removeAllListeners("exit");
      child.kill("SIGKILL");
      await new Promise<void>((r) => {
        if (child.exitCode !== null || child.signalCode !== null) r();
        else child.once("exit", () => r());
      });
    },
  };
}
