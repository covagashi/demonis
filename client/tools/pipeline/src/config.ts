import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** Raíz del monorepo (tools/pipeline/src -> ..). */
export const ROOT = path.resolve(here, "..", "..", "..");
/** Directorio del paquete tools/pipeline. */
export const PIPELINE_DIR = path.resolve(here, "..");

const pkg = JSON.parse(
  readFileSync(path.join(PIPELINE_DIR, "package.json"), "utf8"),
) as { version: string };
export const PIPELINE_VERSION = pkg.version;

/**
 * Límite de heap para TODA invocación de java del pipeline (el PC tiene 16 GB;
 * una JVM sin límite ya tumbó una sesión). Nunca superar -Xmx2g.
 */
export const JAVA_HEAP = "-Xmx1536m";

/** Argumentos de java con el límite de heap delante. */
export function javaArgs(args: string[]): string[] {
  return [JAVA_HEAP, ...args];
}

/**
 * Límite de memoria para TODA invocación de php del pipeline (arakne/swf). El PC tiene 16 GB
 * compartidos: nada de `-d memory_limit=-1`. 2G cubre `g3_frigost3.swf` (131 MB, medido con 1G).
 */
export const PHP_MEMORY_LIMIT = "2G";

/** Argumentos de php con el límite de memoria delante. */
export function phpArgs(args: string[]): string[] {
  return ["-d", `memory_limit=${PHP_MEMORY_LIMIT}`, ...args];
}

/**
 * Punto de entrada de arakne/swf (instalado por la etapa `vendor` con composer). Es
 * `php/swf-extract.php` y no `vendor/bin/swf-extract` porque sustituye las clases del
 * resplandor y la sombra interiores, que en arakne 0.5.3 abortan el carácter (sprint 07, T8).
 */
export const ARAKNE_BIN = path.join(PIPELINE_DIR, "php", "swf-extract.php");

export interface PipelinePaths {
  /** Retrocliente de Demonis (solo lectura). */
  rc: string;
  /** assets-out/ */
  out: string;
  /** assets-out/_build/ */
  build: string;
  /** .pipeline-cache/ */
  cache: string;
  /** tools/pipeline/vendor/ */
  vendor: string;
  /** tools/pipeline/php/ */
  php: string;
  /** tools/pipeline/vendor.lock.json */
  vendorLock: string;
}

export function resolvePaths(opts: {
  rc?: string | undefined;
  out?: string | undefined;
  cache?: string | undefined;
}): PipelinePaths {
  const rcOpt = opts.rc ?? process.env.DC_RC;
  const rc = path.resolve(
    ROOT,
    rcOpt ?? "../Demonis/03-retro/resources/app/retroclient",
  );
  const out = path.resolve(ROOT, opts.out ?? "assets-out");
  const cache = path.resolve(
    ROOT,
    opts.cache ?? process.env.DC_CACHE ?? ".pipeline-cache",
  );
  return {
    rc,
    out,
    build: path.join(out, "_build"),
    cache,
    vendor: path.join(PIPELINE_DIR, "vendor"),
    php: path.join(PIPELINE_DIR, "php"),
    vendorLock: path.join(PIPELINE_DIR, "vendor.lock.json"),
  };
}
