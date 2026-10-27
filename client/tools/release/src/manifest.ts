import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";

/** Forma de `assets-out/manifest.json` (contrato C6). */
export interface AssetManifest {
  version: string;
  pipelineVersion: string;
  sources?: unknown;
  files: Record<string, string>;
  scales?: unknown;
}

/** Misma serialización que `stableStringify` de tools/pipeline (no se importa: nada importa @dc/pipeline). */
export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortValue(value))}\n`;
}

function sortValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortValue);
  if (v !== null && typeof v === "object") {
    const out = Object.create(null) as Record<string, unknown>;
    for (const k of Object.keys(v).sort()) {
      out[k] = sortValue((v as Record<string, unknown>)[k]);
    }
    return out;
  }
  return v;
}

export function sha1OfString(text: string | Uint8Array): string {
  return createHash("sha1").update(text).digest("hex");
}

export function sha1OfFile(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash("sha1");
    const stream = createReadStream(path);
    stream.on("error", reject);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

/** `version` de C6: 12 primeros hex del sha1 de `stableStringify(files)`. */
export function manifestVersion(files: Record<string, string>): string {
  return sha1OfString(stableStringify(files)).slice(0, 12);
}

export function parseManifest(text: string, origin: string): AssetManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`${origin}: JSON inválido (${(error as Error).message})`);
  }
  const m = raw as Partial<AssetManifest> | null;
  if (
    m === null ||
    typeof m !== "object" ||
    typeof m.version !== "string" ||
    typeof m.files !== "object" ||
    m.files === null
  ) {
    throw new Error(
      `${origin}: no tiene la forma de manifest.json (version, files)`,
    );
  }
  return m as AssetManifest;
}

export async function readManifest(path: string): Promise<AssetManifest> {
  return parseManifest(await readFile(path, "utf8"), path);
}

/** Compara versiones `x.y.z[-pre]`: negativo si a < b. */
export function compareSemver(a: string, b: string): number {
  const split = (v: string) => {
    const [core = "", pre] = v.trim().split("-", 2);
    const nums = core.split(".").map((n) => Number.parseInt(n, 10) || 0);
    return { nums, pre };
  };
  const pa = split(a);
  const pb = split(b);
  for (let i = 0; i < 3; i++) {
    const d = (pa.nums[i] ?? 0) - (pb.nums[i] ?? 0);
    if (d !== 0) return d;
  }
  if (pa.pre === pb.pre) return 0;
  if (pa.pre === undefined) return 1;
  if (pb.pre === undefined) return -1;
  return pa.pre < pb.pre ? -1 : 1;
}
