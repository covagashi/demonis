/**
 * Comprobaciones del manifiesto descargado (sprint 31, T3). `stableStringify` replica la de
 * `tools/pipeline` (nada de runtime importa herramientas): claves ordenadas y salto final.
 */

import { createHash } from "node:crypto";

import { SHA1_RE } from "./channel";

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

export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortValue(value))}\n`;
}

export function sha1Hex(data: string | Uint8Array): string {
  return createHash("sha1").update(data).digest("hex");
}

/** `version` de C6: 12 primeros hex del `sha1` de `stableStringify(files)`. */
export function manifestVersionOf(files: Readonly<Record<string, string>>) {
  return sha1Hex(stableStringify(files)).slice(0, 12);
}

export class ManifestError extends Error {
  readonly code: "manifestInvalid" | "manifestVersion";
  constructor(code: ManifestError["code"], message: string) {
    super(message);
    this.name = "ManifestError";
    this.code = code;
  }
}

/** Valida forma y coherencia de `version` con `files`; devuelve `files`. */
export function parseRemoteManifest(text: string): {
  version: string;
  files: Record<string, string>;
} {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ManifestError("manifestInvalid", "el manifiesto no es JSON");
  }
  const m = raw as { version?: unknown; files?: unknown } | null;
  if (
    m === null ||
    typeof m !== "object" ||
    typeof m.version !== "string" ||
    typeof m.files !== "object" ||
    m.files === null ||
    Array.isArray(m.files)
  ) {
    throw new ManifestError("manifestInvalid", "forma de manifiesto no válida");
  }
  const files = m.files as Record<string, unknown>;
  for (const [path, sha1] of Object.entries(files)) {
    if (typeof sha1 !== "string" || !SHA1_RE.test(sha1) || path === "") {
      throw new ManifestError("manifestInvalid", "entrada de files no válida");
    }
  }
  const typed = files as Record<string, string>;
  if (manifestVersionOf(typed) !== m.version) {
    throw new ManifestError(
      "manifestVersion",
      "version no coincide con el sha1 de files",
    );
  }
  return { version: m.version, files: typed };
}
