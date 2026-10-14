/**
 * Excepciones de la etapa `verify` (`tools/pipeline/verify/known-issues.json`). Cada entrada lleva
 * `{ruta, test, motivo, revisadoPor}`; `ruta` coincide con el id del caso o con un prefijo suyo
 * hasta una barra (`sprites/9259` cubre `sprites/9259/staticR/0`) y puede acabar en `*`.
 */
import fs from "node:fs";
import path from "node:path";

import { PIPELINE_DIR } from "../config";

export interface KnownIssue {
  ruta: string;
  /** número del test de A §9 (`9.2`, `9.4`, `9.9`...) */
  test: string;
  motivo: string;
  revisadoPor: string;
  /**
   * 9.2: SSIM mínimo firmado. Si un caso cubierto baja de aquí, vuelve a contar como fuera de umbral
   * sin listar (evita que una firma por prefijo oculte una regresión).
   */
  ssimMin?: number;
  /** 9.4: si está, la entrada solo cubre los fallos de esa regla (`size`, `origin`, `empty`...) */
  regla?: string;
}

export const KNOWN_PATH = path.join(
  PIPELINE_DIR,
  "verify",
  "known-issues.json",
);

export function loadKnown(file = KNOWN_PATH): KnownIssue[] {
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, "utf8")) as KnownIssue[];
  for (const k of raw) {
    if (!k.ruta || !k.test || !k.motivo || !k.revisadoPor) {
      throw new Error(
        `verify/known-issues.json: entrada inválida ${JSON.stringify(k)} (hace falta ruta, test, motivo y revisadoPor)`,
      );
    }
    if (
      k.ssimMin !== undefined &&
      !(typeof k.ssimMin === "number" && k.ssimMin >= 0 && k.ssimMin <= 1)
    ) {
      throw new Error(
        `verify/known-issues.json: ssimMin fuera de [0, 1] en ${k.ruta}`,
      );
    }
  }
  return raw;
}

export function matchKnown(
  list: readonly KnownIssue[],
  test: string,
  ruta: string,
  regla?: string,
): KnownIssue | undefined {
  return list.find((k) => {
    if (k.test !== test) return false;
    if (k.regla !== undefined && k.regla !== regla) return false;
    if (k.ruta.endsWith("*")) return ruta.startsWith(k.ruta.slice(0, -1));
    return ruta === k.ruta || ruta.startsWith(`${k.ruta}/`);
  });
}
