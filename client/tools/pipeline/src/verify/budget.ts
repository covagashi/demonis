/**
 * Test 9.9 (sprint 10, T3): presupuesto de tamaño por categoría. Suma lo que hay en `assets-out`
 * (los idiomas, tras gzip de nivel 9 fichero a fichero) y lo compara con `tools/pipeline/verify/budget.json`.
 * Una categoría falla si supera su objetivo en más de un 10 %.
 */
import fs from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { PIPELINE_DIR, type PipelinePaths } from "../config";
import { walk } from "../util/fs";

const MIB = 1024 * 1024;

export interface BudgetCategory {
  id: string;
  name: string;
  /** carpetas de `assets-out` que suman en la categoría */
  paths: string[];
  /** objetivo de A §9.9, en `unit` */
  target: number;
  /** presupuesto provisional fijado por un informe de sprint (informativo) */
  provisional?: { value: number; source: string };
  /** objetivo vigente tras la revisión T5, con su justificación; si existe, manda sobre `target` */
  adjusted?: { value: number; reason: string };
  /** medir tras gzip de nivel 9 por fichero */
  gzip?: boolean;
}

export interface BudgetFile {
  schema: 1;
  unit: "MiB";
  tolerance: number;
  categories: BudgetCategory[];
}

export const BUDGET_PATH = path.join(PIPELINE_DIR, "verify", "budget.json");

export function loadBudget(file = BUDGET_PATH): BudgetFile {
  return JSON.parse(fs.readFileSync(file, "utf8")) as BudgetFile;
}

export interface BudgetRow {
  id: string;
  name: string;
  bytes: number;
  /** MiB medidos */
  mib: number;
  /** objetivo vigente (`adjusted` si existe, si no `target`) */
  objective: number;
  target: number;
  provisional: number | null;
  /** exceso sobre el objetivo vigente (0,25 = un 25 % por encima) */
  over: number;
  /** exceso sobre el objetivo de A §9.9 */
  overTarget: number;
  fails: boolean;
}

/** Fila de una categoría ya medida; `fails` si supera el objetivo en más de `tolerance`. */
export function evaluateCategory(
  cat: BudgetCategory,
  bytes: number,
  tolerance: number,
): BudgetRow {
  const objective = cat.adjusted?.value ?? cat.target;
  const mib = bytes / MIB;
  return {
    id: cat.id,
    name: cat.name,
    bytes,
    mib,
    objective,
    target: cat.target,
    provisional: cat.provisional?.value ?? null,
    over: mib / objective - 1,
    overTarget: mib / cat.target - 1,
    fails: mib > objective * (1 + tolerance),
  };
}

/** Evalúa todas las categorías a partir de sus tamaños en bytes. */
export function evaluateBudget(
  budget: BudgetFile,
  sizes: Record<string, number>,
): BudgetRow[] {
  return budget.categories.map((c) =>
    evaluateCategory(c, sizes[c.id] ?? 0, budget.tolerance),
  );
}

/** Bytes de una carpeta (o, con `gzip`, de cada fichero tras gzip de nivel 9). */
export function folderBytes(dir: string, gzip = false): number {
  if (!fs.existsSync(dir)) return 0;
  let n = 0;
  for (const abs of walk(dir)) {
    n += gzip
      ? gzipSync(fs.readFileSync(abs), { level: 9 }).length
      : fs.statSync(abs).size;
  }
  return n;
}

export function measureBudget(
  paths: PipelinePaths,
  budget: BudgetFile = loadBudget(),
): { rows: BudgetRow[]; sizes: Record<string, number> } {
  const sizes: Record<string, number> = {};
  for (const c of budget.categories) {
    sizes[c.id] = c.paths
      .map((p) => folderBytes(path.join(paths.out, p), c.gzip === true))
      .reduce((a, b) => a + b, 0);
  }
  return { rows: evaluateBudget(budget, sizes), sizes };
}
