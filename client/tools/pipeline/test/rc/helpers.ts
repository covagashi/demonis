import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { type PipelinePaths, ROOT, resolvePaths } from "../../src/config";
import { sha1 } from "../../src/util/hash";

export const base = resolvePaths({});

/** Workers de las etapas en los tests (el PC comparte RAM: por defecto 2). */
export const JOBS = Number(process.env.DC_JOBS ?? "2");
/** Workers del lado "alto" de los tests de determinismo (el sprint pide 8). */
export const JOBS_HIGH = Number(process.env.DC_JOBS_HIGH ?? "8");

export function requireRc(): void {
  if (!fs.existsSync(base.rc)) {
    throw new Error(`RC no encontrado: ${base.rc}; define DC_RC`);
  }
}

/** Rutas con OUT y caché en un directorio temporal nuevo (RC es el real, solo lectura). */
export function tmpPaths(tag: string): PipelinePaths {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `dc-${tag}-`));
  const out = path.join(root, "out");
  return {
    ...base,
    out,
    build: path.join(out, "_build"),
    cache: path.join(root, "cache"),
  };
}

/** Ejecuta un script de `reference/py` con `uv run python -I` desde la raíz del repo. */
export function runPython(script: string, args: string[]): void {
  execFileSync(
    "uv",
    [
      "run",
      "python",
      "-I",
      path.join("tools", "pipeline", "reference", "py", script),
      ...args,
    ],
    { cwd: ROOT, stdio: "pipe", maxBuffer: 1 << 28 },
  );
}

/** sha1 de la lista ordenada `ruta:sha1` de todos los ficheros de un directorio. */
export function hashTree(dir: string): string {
  const lines: string[] = [];
  const walk = (d: string) => {
    for (const e of fs
      .readdirSync(d, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else
        lines.push(
          `${path.relative(dir, p)}:${createHash("sha1").update(fs.readFileSync(p)).digest("hex")}`,
        );
    }
  };
  walk(dir);
  return sha1(lines.join("\n"));
}

export const readJson = <T>(p: string): T =>
  JSON.parse(fs.readFileSync(p, "utf8")) as T;
