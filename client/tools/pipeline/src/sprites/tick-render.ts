/**
 * Renderizado de ticks con `php/tick.php` (arakne/swf): una invocación de PHP por fichero, con
 * todas sus animaciones; los SVG llegan por stdout a medida que se producen.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PIPELINE_DIR, phpArgs } from "../config";

export const TICK_PHP = path.join(PIPELINE_DIR, "php", "tick.php");
/** Variante para hechizos (sprint 09): admite `h`, instancias borradas que no se dibujan. */
export const SPELL_TICK_PHP = path.join(PIPELINE_DIR, "php", "spell-tick.php");

export interface TickJob {
  /** nombre del export; `null` = línea de tiempo raíz del SWF */
  name: string | null;
  /** id de carácter del export (arakne no encuentra por nombre algunos exports) */
  id?: number;
  /** `s`: ruta de profundidades -> frame (README: ver cabecera de tick.php) */
  ticks: { s: Record<string, number>; h?: string[] }[];
}

export interface RenderedTick {
  job: number;
  tick: number;
  svg?: string;
  error?: string;
  /** el frame salió sin los filtros que arakne no implementa */
  warning?: string;
}

/** Ruta de profundidades absoluta de una instancia de sublínea (`d|sub|i` anidadas con `/`). */
export function absPath(wrapPath: string, key: string): string {
  const parts = key.split("/").map((p) => p.split("|")[0] as string);
  return [wrapPath, ...parts].filter((p) => p !== "").join(".");
}

/**
 * Renderiza los ticks de los trabajos, en orden. Lanza si PHP termina con error y no produjo
 * todos los ticks pedidos.
 */
export async function* renderTicks(
  swfPath: string,
  jobs: readonly TickJob[],
  script: string = TICK_PHP,
): AsyncGenerator<RenderedTick> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dc-ticks-"));
  const specPath = path.join(dir, "jobs.json");
  fs.writeFileSync(specPath, JSON.stringify({ jobs }));
  const child = spawn("php", phpArgs([script, swfPath, specPath]), {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let err = "";
  child.stderr.on("data", (d: Buffer) => {
    if (err.length < 4096) err += d.toString("utf8");
  });
  const exit = new Promise<number | null>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => resolve(code));
  });
  let buf: Buffer = Buffer.alloc(0);
  let produced = 0;
  const pw: { w: { job: number; tick: number; msg: string } | null } = {
    w: null,
  };
  const expected = jobs.reduce((n, j) => n + j.ticks.length, 0);
  try {
    for await (const chunk of child.stdout as AsyncIterable<Buffer>) {
      buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
      for (;;) {
        const nl = buf.indexOf(10);
        if (nl < 0) break;
        const head = buf.toString("utf8", 0, nl);
        const t = /^T (\d+) (\d+) (\d+)$/.exec(head);
        if (t) {
          const len = Number(t[3]);
          if (buf.length < nl + 1 + len + 1) break;
          const svg = buf.toString("utf8", nl + 1, nl + 1 + len);
          buf = buf.subarray(nl + 1 + len + 1);
          produced += 1;
          const job = Number(t[1]);
          const tick = Number(t[2]);
          const warning =
            pw.w && pw.w.job === job && pw.w.tick === tick
              ? pw.w.msg
              : undefined;
          pw.w = null;
          yield {
            job,
            tick,
            svg,
            ...(warning !== undefined ? { warning } : {}),
          };
          continue;
        }
        const e = /^E (\d+) (\d+) (.*)$/.exec(head);
        buf = buf.subarray(nl + 1);
        if (e) {
          produced += 1;
          yield { job: Number(e[1]), tick: Number(e[2]), error: e[3] ?? "" };
        }
        // otra línea (aviso de PHP en stdout): se ignora
      }
    }
    const code = await exit;
    if (code !== 0 && produced < expected) {
      const lines = err
        .split(/\r?\n/)
        .filter((l) => l.length > 0 && !/Module .* already loaded/.test(l));
      throw new Error(
        `tick.php -> código ${code} (${path.basename(swfPath)}): ${lines.join(" | ").slice(-600)}`,
      );
    }
  } finally {
    child.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
