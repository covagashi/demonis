import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { threadId } from "node:worker_threads";
import { gunzipSync, gzipSync } from "node:zlib";

import { ARAKNE_BIN, phpArgs } from "../config";
import { ensureDir } from "../util/fs";
import { sha1File } from "../util/hash";

/** Máximo de ids por invocación de PHP (sprint 07, T1). */
export const ARAKNE_BATCH = 200;

export interface ExportOpts {
  /** `--full-animation`: los frames se cuentan sobre los sprites incluidos */
  fullAnimation?: boolean;
  /** solo estos frames (1-based); por defecto todos */
  frames?: number[];
  /** `export` (`-e`, por defecto) o `character` (`-c`, id de carácter) */
  by?: "export" | "character";
  /** no lanzar si algún id no produce ficheros (devuelve lista vacía) */
  allowMissing?: boolean;
  /** si se pasa, recoge el motivo por el que arakne falló con cada id sin SVG */
  errors?: Map<string, string>;
}

/** Separador entre nombre y frame en los ficheros de salida (`{name}@{frame}`). */
const NAME_PATTERN = "{name}@{frame}.{ext}";

function optsKey(o: ExportOpts): string {
  const frames =
    o.frames === undefined
      ? "all"
      : [...o.frames].sort((a, b) => a - b).join("-");
  return `${o.by ?? "export"}-${o.fullAnimation ? "full" : "own"}-${frames}`;
}

/** Nombre de fichero seguro para un id de export (los ids son alfanuméricos en la práctica). */
const safe = (id: string): string => id.replace(/[^A-Za-z0-9_.-]/g, "_");

function framesFromDir(dir: string, ids: string[]): Map<string, string[]> {
  const byId = new Map<string, Map<number, string>>();
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".svg")) continue;
    const stem = f.slice(0, -".svg".length);
    const at = stem.lastIndexOf("@");
    if (at < 0) continue;
    const id = stem.slice(0, at);
    const fr = stem.slice(at + 1);
    const k = fr === "" ? 1 : Number(fr);
    if (!Number.isInteger(k)) continue;
    const m = byId.get(id) ?? new Map<number, string>();
    m.set(k, fs.readFileSync(path.join(dir, f), "utf8"));
    byId.set(id, m);
  }
  const out = new Map<string, string[]>();
  for (const id of ids) {
    const m = byId.get(id);
    if (!m) continue;
    out.set(
      id,
      [...m.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]),
    );
  }
  return out;
}

/** Primer SWF de los argumentos y cuántos más hay (el mensaje de error no debe ocupar 5 KB). */
function swfArgs(args: string[]): string {
  const swfs = args.filter((a) => /.swf$/i.test(a));
  const first = swfs[0] ? path.basename(swfs[0]) : "";
  return swfs.length > 1 ? `${first} y ${swfs.length - 1} más` : first;
}

function runPhp(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn("php", phpArgs([ARAKNE_BIN, ...args]), {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let err = "";
    let out = "";
    p.stdout.on("data", (d: Buffer) => {
      out += d.toString("utf8");
      if (out.length > 16384) out = out.slice(-8192);
    });
    p.stderr.on("data", (d: Buffer) => {
      if (err.length < 8192) err += d.toString("utf8");
    });
    p.on("error", reject);
    p.on("close", (code) => {
      if (code === 0) resolve();
      else {
        const lines = `${err}
${out.slice(-2000)}`
          .split(/\r?\n/)
          .filter((l) => l.length > 0 && !/Module .* already loaded/.test(l));
        reject(
          new Error(
            `swf-extract -> código ${code} (${swfArgs(args)}): ${lines.join(" | ").slice(-900)}`,
          ),
        );
      }
    });
  });
}

/**
 * Exporta símbolos de un SWF a SVG con arakne/swf (proceso externo), de 200 en 200.
 * Devuelve `id -> SVG por frame` (en orden de frame). Con `cacheDir`, guarda cada
 * resultado en `<cacheDir>/<sha1 del swf>/<opciones>/<id>.json.gz` y no vuelve a
 * ejecutar PHP para lo ya exportado.
 */
export async function exportSymbols(
  swfPath: string,
  ids: string[],
  opts: ExportOpts = {},
  cacheDir?: string,
): Promise<Map<string, string[]>> {
  const result = new Map<string, string[]>();
  const key = optsKey(opts);
  const swfSha1 = cacheDir ? await sha1File(swfPath) : "";
  const entry = (id: string): string =>
    path.join(cacheDir ?? "", swfSha1, key, `${safe(id)}.json.gz`);

  const todo: string[] = [];
  for (const id of ids) {
    if (cacheDir && fs.existsSync(entry(id))) {
      const frames = JSON.parse(
        gunzipSync(fs.readFileSync(entry(id))).toString("utf8"),
      ) as string[];
      result.set(id, frames);
    } else todo.push(id);
  }

  const flag = opts.by === "character" ? "-c" : "-e";
  let seq = 0;
  /** Una invocación de PHP; si falla se conserva lo que sí produjo y se reintenta id a id. */
  const exportBatch = async (batch: string[]): Promise<void> => {
    const tmpRoot = cacheDir ?? os.tmpdir();
    const tmp = path.join(
      tmpRoot,
      `_tmp-${process.pid}-${threadId}-${Date.now()}-${seq++}`,
    );
    ensureDir(tmp);
    let failure: string | undefined;
    try {
      const args: string[] = [];
      for (const id of batch) args.push(flag, id);
      if (opts.fullAnimation) args.push("--full-animation");
      if (opts.frames)
        for (const f of opts.frames) args.push("--frames", String(f));
      args.push(
        "--frame-format",
        "svg",
        "--output-filename",
        NAME_PATTERN,
        swfPath,
        tmp,
      );
      try {
        await runPhp(args);
      } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
      }
      const got = framesFromDir(tmp, batch);
      const missing: string[] = [];
      for (const id of batch) {
        const frames = got.get(id);
        if (!frames || frames.length === 0) {
          missing.push(id);
          continue;
        }
        result.set(id, frames);
        if (cacheDir) {
          ensureDir(path.dirname(entry(id)));
          fs.writeFileSync(
            entry(id),
            gzipSync(Buffer.from(JSON.stringify(frames)), { level: 6 }),
          );
        }
      }
      if (missing.length > 0 && failure !== undefined && batch.length > 1) {
        for (const id of missing) await exportBatch([id]);
        return;
      }
      for (const id of missing) {
        const why = failure ?? "no produjo ficheros";
        opts.errors?.set(id, why);
        if (!opts.allowMissing) {
          throw new Error(
            `arakne no produjo SVG para ${flag} ${id} en ${path.basename(swfPath)}: ${why}`,
          );
        }
        result.set(id, []);
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
  for (let i = 0; i < todo.length; i += ARAKNE_BATCH) {
    await exportBatch(todo.slice(i, i + ARAKNE_BATCH));
  }
  return result;
}

/**
 * Frame 1 de la línea de tiempo raíz de cada SWF (`--timeline --frames 1`), de 100 en 100 por
 * directorio. Devuelve `ruta del swf -> SVG` (`null` si arakne no produjo nada). Con `cacheDir`
 * guarda cada SVG en `<cacheDir>/timeline/<sha1 del swf>.svg.gz`.
 */
export async function exportTimeline(
  swfPaths: string[],
  cacheDir?: string,
  errorsOut?: Map<string, string>,
): Promise<Map<string, string | null>> {
  const result = new Map<string, string | null>();
  const entry = (sha: string): string =>
    path.join(cacheDir ?? "", "timeline", `${sha}.svg.gz`);
  const shas = new Map<string, string>();
  const todo = new Map<string, string[]>();
  for (const p of swfPaths) {
    const sha = await sha1File(p);
    shas.set(p, sha);
    if (cacheDir && fs.existsSync(entry(sha))) {
      result.set(p, gunzipSync(fs.readFileSync(entry(sha))).toString("utf8"));
      continue;
    }
    const dir = path.dirname(p);
    todo.set(dir, [...(todo.get(dir) ?? []), p]);
  }
  const errors = new Map<string, string>();
  const doBatch = async (batch: string[]): Promise<void> => {
    const tmp = path.join(
      cacheDir ?? os.tmpdir(),
      `_tmp-${process.pid}-${threadId}-${Date.now()}-${seq++}`,
    );
    ensureDir(tmp);
    try {
      let failure: string | undefined;
      try {
        await runPhp([
          "--timeline",
          "--frames",
          "1",
          "--frame-format",
          "svg",
          "--output-filename",
          "{basename}.{ext}",
          ...batch,
          tmp,
        ]);
      } catch (e) {
        failure = e instanceof Error ? e.message : String(e);
      }
      const missing: string[] = [];
      for (const p of batch) {
        const stem = path.basename(p, path.extname(p));
        const out = path.join(tmp, `${stem}.svg`);
        if (!fs.existsSync(out)) {
          missing.push(p);
          continue;
        }
        const svg = fs.readFileSync(out, "utf8");
        result.set(p, svg);
        if (cacheDir) {
          const sha = shas.get(p) as string;
          ensureDir(path.dirname(entry(sha)));
          fs.writeFileSync(
            entry(sha),
            gzipSync(Buffer.from(svg), { level: 6 }),
          );
        }
      }
      if (missing.length > 0 && failure !== undefined && batch.length > 1) {
        for (const p of missing) await doBatch([p]);
        return;
      }
      for (const p of missing) {
        result.set(p, null);
        errors.set(p, failure ?? "no produjo ficheros");
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  };
  let seq = 0;
  for (const files of todo.values()) {
    for (let i = 0; i < files.length; i += 100) {
      await doBatch(files.slice(i, i + 100));
    }
  }
  if (errorsOut) for (const [k, v] of errors) errorsOut.set(k, v);
  return result;
}
