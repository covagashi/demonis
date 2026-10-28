/**
 * Etapa `ui-inventory` (sprint 32, T2): inventario de las pantallas del cliente Flash. Lista las
 * clases AS2 de `dofus.graphics.gapi.ui.**` del descompilado del loader (`<cache>/loader_as`, etapa
 * `vendor`) y las reparte entre los exports `UI_*` de `loader.swf` (los clips de cada pantalla).
 * Salida: `assets-out/_build/ui-inventory.json`, determinista (sin fechas ni rutas absolutas).
 * Solo se lee; nada de esto se ejecuta en el cliente (regla 1 de AGENTS.md).
 */

import fs from "node:fs";
import path from "node:path";

import type { PipelinePaths } from "../config";
import { parseSwf } from "../swf/parse";
import { ensureDir, toRel, walk } from "../util/fs";
import { stableStringifyPretty } from "../util/json";

/** Carpeta de las clases de pantalla dentro de `<cache>/loader_as/scripts`. */
export const UI_CLASS_DIR = "__Packages/dofus/graphics/gapi/ui";

export interface UiInventoryClass {
  /** Nombre relativo a `dofus.graphics.gapi.ui`, con puntos (`Inventory`, `inventory.ContainerBackground`). */
  class: string;
  /** Ruta del `.as` relativa a `<cache>/loader_as/scripts`. */
  file: string;
  /** Exports `UI_*` de `loader.swf` que pertenecen a la clase, ordenados. */
  exports: string[];
}

export interface UiInventory {
  classes: UiInventoryClass[];
  /** Exports `UI_*` que no se pudieron atribuir a ninguna clase, ordenados. */
  unmatchedExports: string[];
}

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Clases `.as` bajo `scriptsDir/<UI_CLASS_DIR>`, ordenadas por nombre. */
export function listUiClasses(
  scriptsDir: string,
): Array<{ class: string; file: string }> {
  const root = path.join(scriptsDir, ...UI_CLASS_DIR.split("/"));
  if (!fs.existsSync(root)) {
    throw new Error(
      `ui-inventory: falta ${root}; ejecuta \`pnpm pipeline vendor\` para regenerar el descompilado del loader`,
    );
  }
  const out: Array<{ class: string; file: string }> = [];
  for (const abs of walk(root)) {
    if (!abs.endsWith(".as")) continue;
    out.push({
      class: toRel(abs, root).replace(/\.as$/, "").split("/").join("."),
      file: toRel(abs, scriptsDir),
    });
  }
  return out.sort((a, b) => cmp(a.class, b.class));
}

/** Nombres `UI_*` exportados por un `loader.swf`. */
export function readUiExports(loaderSwf: string): string[] {
  const sw = parseSwf(fs.readFileSync(loaderSwf));
  return [...sw.exports.keys()].filter((n) => n.startsWith("UI_")).sort(cmp);
}

/**
 * Atribuye cada export a una clase: primero por nombre exacto (`UI_Inventory` → `Inventory`,
 * incluidas las variantes `_TripleFramerate`); si no, a la clase de primer nivel cuyo nombre sea el
 * prefijo más largo del export (`UI_InventoryGridBackground` → `Inventory`). El resto queda sin atribuir.
 */
export function buildUiInventory(
  classes: Array<{ class: string; file: string }>,
  exportNames: string[],
): UiInventory {
  const rows: UiInventoryClass[] = classes.map((c) => ({
    class: c.class,
    file: c.file,
    exports: [],
  }));
  const byExact = new Map<string, UiInventoryClass>();
  const topLevel: UiInventoryClass[] = [];
  for (const r of rows) {
    const simple = r.class.split(".").pop() as string;
    if (!byExact.has(simple) || !r.class.includes(".")) byExact.set(simple, r);
    if (!r.class.includes(".")) topLevel.push(r);
  }
  const prefixes = [...topLevel].sort(
    (a, b) => b.class.length - a.class.length || cmp(a.class, b.class),
  );
  const unmatched: string[] = [];
  for (const exp of [...exportNames].sort(cmp)) {
    const base = exp.replace(/^UI_/, "");
    const exact = byExact.get(
      base.replace(/_(TripleFramerate|TripleFrameRate)$/, ""),
    );
    const target = exact ?? prefixes.find((c) => base.startsWith(c.class));
    if (target === undefined) unmatched.push(exp);
    else target.exports.push(exp);
  }
  return { classes: rows, unmatchedExports: unmatched };
}

export interface UiInventoryResult {
  code: number;
  classes: number;
  exports: number;
  unmatchedExports: number;
  out: string;
}

export async function stageUiInventory(
  paths: PipelinePaths,
): Promise<UiInventoryResult> {
  const scriptsDir = path.join(paths.cache, "loader_as", "scripts");
  const loaderSwf = path.join(paths.rc, "loader.swf");
  if (!fs.existsSync(loaderSwf)) {
    throw new Error(
      `ui-inventory: RC no encontrado: ${loaderSwf}; define DC_RC`,
    );
  }
  const exportNames = readUiExports(loaderSwf);
  const inv = buildUiInventory(listUiClasses(scriptsDir), exportNames);
  ensureDir(paths.build);
  const out = path.join(paths.build, "ui-inventory.json");
  fs.writeFileSync(out, stableStringifyPretty(inv));
  const attributed = inv.classes.reduce((n, c) => n + c.exports.length, 0);
  console.log(
    `ui-inventory: ${inv.classes.length} clases, ${exportNames.length} exports UI_* (${attributed} atribuidos, ${inv.unmatchedExports.length} sin clase)`,
  );
  return {
    code: 0,
    classes: inv.classes.length,
    exports: exportNames.length,
    unmatchedExports: inv.unmatchedExports.length,
    out,
  };
}
