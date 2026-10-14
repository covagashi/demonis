/**
 * Exportación por lotes con JPEXS FFDec (sprint 10, T1). Una invocación de la JVM exporta varios
 * ids de un mismo SWF (`-selectid a,b,c`) y, para animaciones, varios subframes (`-sublength N`:
 * un SVG por frame de la línea de tiempo anidada). Los SVG se cachean por sha1 del SWF.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";

import { javaArgs, type PipelinePaths } from "../config";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";

const execFileP = promisify(execFile);

/** Versión de FFDec fijada por `vendor.lock.json` (parte de la clave de caché). */
export const FFDEC_VERSION = "26.2.1";

export interface FfdecSpriteRequest {
  /** ruta absoluta del SWF */
  swf: string;
  /** ids de carácter (DefineSprite) */
  ids: number[];
  /** número de subframes por sprite (1 = solo el primero) */
  frames: number;
}

/** Marcos exportados por id de carácter: `frames[k]` = SVG del subframe `k` (0-based). */
export type FfdecFrames = Map<number, string[]>;

function jarPath(paths: PipelinePaths): string {
  return path.join(paths.vendor, "ffdec", "ffdec.jar");
}

function cacheFile(
  paths: PipelinePaths,
  swfSha1: string,
  id: number,
  frames: number,
): string {
  return path.join(
    paths.cache,
    "verify-ffdec",
    FFDEC_VERSION,
    swfSha1.slice(0, 2),
    `${swfSha1}-${id}-${frames}.json.gz`,
  );
}

/** Lee los SVG de `DefineSprite_<id>_*` (con o sin nivel extra de carpeta por `-sublength`). */
function readExport(dir: string, ids: number[]): FfdecFrames {
  const out: FfdecFrames = new Map();
  if (!fs.existsSync(dir)) return out;
  const dirs = fs.readdirSync(dir, { withFileTypes: true });
  for (const id of ids) {
    const d = dirs.find(
      (e) =>
        e.isDirectory() &&
        (e.name === `DefineSprite_${id}` ||
          e.name.startsWith(`DefineSprite_${id}_`)),
    );
    if (!d) continue;
    const found = new Map<number, string>();
    const scan = (p: string): void => {
      for (const e of fs.readdirSync(p, { withFileTypes: true })) {
        const q = path.join(p, e.name);
        if (e.isDirectory()) scan(q);
        else if (/^\d+\.svg$/.test(e.name)) {
          const n = Number.parseInt(e.name, 10);
          // con carpeta intermedia (`1/<n>.svg`) la numeración de dentro es la de subframes
          if (!found.has(n)) found.set(n, fs.readFileSync(q, "utf8"));
        }
      }
    };
    scan(path.join(dir, d.name));
    if (found.size === 0) continue;
    const max = Math.max(...found.keys());
    const list: string[] = [];
    for (let k = 1; k <= max; k++) list.push(found.get(k) ?? "");
    out.set(id, list);
  }
  return out;
}

async function runFfdec(
  paths: PipelinePaths,
  req: FfdecSpriteRequest,
  outDir: string,
): Promise<void> {
  const args = [
    "-jar",
    jarPath(paths),
    "-format",
    "sprite:svg",
    "-selectid",
    req.ids.join(","),
    ...(req.frames > 1 ? ["-sublength", String(req.frames)] : []),
    "-export",
    "sprite",
    outDir,
    req.swf,
  ];
  await execFileP("java", javaArgs(args), {
    maxBuffer: 1 << 26,
    timeout: 600000,
  });
}

/**
 * Exporta los sprites pedidos con FFDec reutilizando la caché. Devuelve, por id, los SVG de los
 * subframes que FFDec produjo (los ids que FFDec no exporta no aparecen).
 */
export async function ffdecSprites(
  paths: PipelinePaths,
  req: FfdecSpriteRequest,
): Promise<FfdecFrames> {
  const sha = await sha1File(req.swf);
  const out: FfdecFrames = new Map();
  const missing: number[] = [];
  for (const id of req.ids) {
    const f = cacheFile(paths, sha, id, req.frames);
    if (fs.existsSync(f)) {
      out.set(id, JSON.parse(gunzipSync(fs.readFileSync(f)).toString("utf8")));
    } else {
      missing.push(id);
    }
  }
  if (missing.length === 0) return out;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dc-ffdec-"));
  try {
    await runFfdec(paths, { ...req, ids: missing }, tmp);
    const got = readExport(tmp, missing);
    for (const [id, frames] of got) {
      out.set(id, frames);
      const f = cacheFile(paths, sha, id, req.frames);
      ensureDir(path.dirname(f));
      fs.writeFileSync(
        f,
        gzipSync(Buffer.from(JSON.stringify(frames)), { level: 9 }),
      );
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}

/** Fotograma 1 de la línea de tiempo raíz de un SWF como SVG (`-export frame`, `-select 1`). */
export async function ffdecRootFrame(
  paths: PipelinePaths,
  swf: string,
): Promise<string | undefined> {
  const sha = await sha1File(swf);
  // id 0 con una sola frame: la raíz (sin el color de fondo del SWF, `-ignorebackground`)
  const f = cacheFile(paths, sha, 0, 1).replace(
    ".json.gz",
    "-root-nobg.json.gz",
  );
  if (fs.existsSync(f)) {
    const l = JSON.parse(
      gunzipSync(fs.readFileSync(f)).toString("utf8"),
    ) as string[];
    return l[0];
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dc-ffdec-"));
  try {
    await execFileP(
      "java",
      javaArgs([
        "-jar",
        jarPath(paths),
        "-ignorebackground",
        "-format",
        "frame:svg",
        "-select",
        "1",
        "-export",
        "frame",
        tmp,
        swf,
      ]),
      { maxBuffer: 1 << 26, timeout: 600000 },
    );
    const files: string[] = [];
    const scan = (p: string): void => {
      for (const e of fs.readdirSync(p, { withFileTypes: true })) {
        const q = path.join(p, e.name);
        if (e.isDirectory()) scan(q);
        else if (e.name.endsWith(".svg")) files.push(q);
      }
    };
    scan(tmp);
    files.sort();
    const first = files[0];
    if (first === undefined) return undefined;
    const svg = fs.readFileSync(first, "utf8");
    ensureDir(path.dirname(f));
    fs.writeFileSync(
      f,
      gzipSync(Buffer.from(JSON.stringify([svg])), { level: 9 }),
    );
    return svg;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
