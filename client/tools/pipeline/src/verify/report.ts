/**
 * Informe de la etapa `verify`: `BUILD/verify-report.json` (todo el detalle) y
 * `BUILD/verify-report.md` (resumen legible en español para la revisión T5).
 */
import fs from "node:fs";
import path from "node:path";

import { ensureDir } from "../util/fs";
import { stableStringifyPretty } from "../util/json";
import type { BudgetRow } from "./budget";
import type { CoverageReport } from "./coverage";
import type { DataReport } from "./data";
import type { DeadFramesReport, EventAccounting } from "./events";
import type { LeverReport } from "./levers";
import type { MapParityResult } from "./map-parity";
import type { OracleReport } from "./oracle";
import type { ReproReport } from "./repro";
import type { SanityReport } from "./sanity";

export type TestStatus =
  | "OK"
  | "FALLO"
  | "PENDIENTE"
  | "INFORMATIVO"
  | "NO EJECUTADO"
  | "ERROR";

export interface TestResult {
  id: string;
  name: string;
  status: TestStatus;
  detail: string;
}

export interface VerifyReport {
  schema: 1;
  pipelineVersion: string;
  /** versión del manifiesto de salida, si existe */
  outVersion: string | null;
  tests: TestResult[];
  /** `verify: OK` si ninguna prueba ejecutada falla */
  ok: boolean;
  coverage?: CoverageReport;
  oracle?: OracleReport;
  sanity?: SanityReport;
  deadFrames?: DeadFramesReport;
  events?: EventAccounting;
  data?: DataReport;
  repro?: ReproReport;
  budget?: { rows: BudgetRow[]; tolerance: number };
  levers?: LeverReport;
  mapParity?: MapParityResult;
  errors: string[];
}

const pct = (v: number, d = 1): string => `${(v * 100).toFixed(d)} %`;
const mib = (v: number): string => `${v.toFixed(1)} MiB`;
const row = (cells: (string | number)[]): string => `| ${cells.join(" | ")} |`;

export function renderMarkdown(r: VerifyReport): string {
  const L: string[] = [];
  L.push("# Informe de verificación del pipeline (sprint 10)", "");
  L.push(
    `Versión del pipeline ${r.pipelineVersion}; versión de salida ${r.outVersion ?? "sin publicar"}. Resultado: **${r.ok ? "verify: OK" : "verify: FALLO"}**.`,
    "",
  );
  L.push("| Test | Nombre | Estado | Detalle |", "|---|---|---|---|");
  for (const t of r.tests) L.push(row([t.id, t.name, t.status, t.detail]));
  L.push("");

  if (r.coverage) {
    const c = r.coverage;
    L.push("## 9.1 Cobertura", "");
    L.push(
      `${c.checked} salidas esperadas comprobadas, ${c.missing.length} ausentes. SWF no comprobados por categoría: ${
        Object.entries(c.unchecked)
          .map(([k, n]) => `${k} ${n}`)
          .join(", ") || "ninguno"
      }.`,
      "",
    );
    for (const m of c.missing.slice(0, 30)) L.push(`- ${m}`);
    if (c.missing.length > 0) L.push("");
  }

  if (r.oracle) {
    const o = r.oracle;
    L.push("## 9.2 Oráculo FFDec (SSIM)", "");
    L.push(
      `Umbral por caso: SSIM >= ${o.threshold} (A §9.2), salvo ${Object.entries(
        o.thresholds ?? {},
      )
        .filter(([, v]) => v !== o.threshold)
        .map(([k, v]) => `${k} ${v}`)
        .join(
          ", ",
        )} (revisión T5). Criterio vigente (T5): todo caso bajo su umbral está firmado en \`verify/known-issues.json\` (y no baja del mínimo firmado) y ninguno queda sin comparar; la proporción sobre el umbral es informativa (referencia de A §9.2: ${pct(o.passRate, 0)}). Resultado: ${o.atOrAbove} de ${o.total} casos en o por encima del umbral (${pct(o.rate)}), ${o.cases.filter((c) => c.status === "known").length} firmados, ${o.unlisted} fuera de umbral sin listar, ${o.errors} sin poder compararse. Tiempo ${o.seconds} s.`,
      "",
    );
    L.push(
      "| Categoría | Casos | >= umbral | Media | Mediana | P5 | Mínimo | Errores |",
      "|---|---|---|---|---|---|---|---|",
    );
    for (const c of o.byCategory) {
      L.push(
        row([
          c.category,
          c.cases,
          `${c.atOrAbove} (${pct(c.atOrAbove / c.cases)})`,
          c.mean.toFixed(4),
          c.median.toFixed(4),
          c.p5.toFixed(4),
          c.min.toFixed(4),
          c.errors,
        ]),
      );
    }
    L.push("");
    if (o.unusedKnown?.length) {
      L.push(
        `Firmas del 9.2 que ya no cubren ningún caso (el caso mejoró; se pueden borrar de \`known-issues.json\`): ${o.unusedKnown.map((r) => `\`${r}\``).join(", ")}.`,
        "",
      );
    }
    const bad = o.cases.filter(
      (c) => c.status === "low" || c.status === "known" || c.status === "error",
    );
    L.push(
      `### Casos fuera de umbral para la revisión T5 (${bad.length})`,
      "",
      "Pares de imágenes en `BUILD/review/verify/<id>-{ours,ffdec,diff}.png` (el id con `/` cambiado por `_`).",
      "",
      "| Caso | SSIM | Ventanas | Estado | Nota |",
      "|---|---|---|---|---|",
    );
    // primero los que hacen fallar la prueba (sin listar o sin comparar), luego los firmados
    const rank = (s: string): number => (s === "known" ? 1 : 0);
    const sorted = [...bad].sort(
      (a, b) =>
        rank(a.status) - rank(b.status) || (a.ssim ?? -1) - (b.ssim ?? -1),
    );
    for (const c of sorted.slice(0, 120)) {
      L.push(
        row([
          `\`${c.id}\``,
          c.ssim === null ? "sin SSIM" : c.ssim.toFixed(4),
          c.windows,
          c.status,
          c.note ?? "",
        ]),
      );
    }
    if (sorted.length > 120) {
      L.push(
        "",
        `(${sorted.length - 120} casos más en \`verify-report.json\`.)`,
      );
    }
    L.push("");
  }

  if (r.sanity) {
    const s = r.sanity;
    L.push("## 9.4 Sanidad global", "");
    L.push(
      `${s.textures} texturas en ${s.pages} páginas de atlas y ${s.looseImages} imágenes sueltas. Fallos sin listar: ${s.failureCount}; en la lista de excepciones: ${s.knownCount}; explicados por el aviso de su etapa: ${s.explainedCount}. Tiempo ${s.seconds} s.`,
      "",
    );
    L.push(
      "| Categoría | Hojas | Texturas | Fallos (por regla) | Excepciones | Explicadas | `origin` informativo | Área repetida |",
      "|---|---|---|---|---|---|---|---|",
    );
    for (const [k, v] of Object.entries(s.byCategory)) {
      L.push(
        row([
          k,
          v.sheets,
          v.textures,
          `${v.failures}${
            v.failures > 0
              ? ` (${Object.entries(v.byRule)
                  .map(([k, n]) => `${k} ${n}`)
                  .join(", ")})`
              : ""
          }`,
          v.known,
          v.explained,
          v.originInfo,
          v.area === 0 ? "-" : pct(v.duplicateArea / v.area),
        ]),
      );
    }
    L.push("");
    const markers = Object.values(s.byCategory).reduce(
      (n, v) => n + v.emptyMarkers,
      0,
    );
    L.push(
      `Marcadores de 1x1 transparente aceptados como "nada que dibujar" (frames horneados vacíos, lados de accesorios sin contenido, piezas vacías): ${markers}; entran en "Explicadas".`,
      "",
    );
    const byRule: Record<string, number> = {};
    for (const f of s.failures) byRule[f.rule] = (byRule[f.rule] ?? 0) + 1;
    if (s.failures.length > 0) {
      L.push(
        `Fallos por regla (de los ${s.failures.length} listados): ${Object.entries(
          byRule,
        )
          .map(([k, n]) => `${k} ${n}`)
          .join(", ")}.`,
        "",
        "| Categoría | Regla | Ruta | Detalle |",
        "|---|---|---|---|",
      );
      for (const f of s.failures.slice(0, 80)) {
        L.push(row([f.category ?? "", f.rule, `\`${f.ruta}\``, f.detail]));
      }
      if (s.failures.length > 60) {
        L.push(
          "",
          `(${s.failures.length - 60} más en \`verify-report.json\`.)`,
        );
      }
      L.push("");
    }
    L.push(
      `Ficheros publicados con contenido idéntico a otro: ${s.duplicateFiles.files} (${mib(s.duplicateFiles.bytes / 1048576)}).`,
      "",
    );
  }

  if (r.deadFrames) {
    const d = r.deadFrames;
    L.push("## 9.5 Frames muertos (informativo)", "");
    L.push(
      `${d.files} ficheros de sprites, ${d.animations} animaciones, ${d.frames} frames publicados y ${d.deadFrames} frames muertos descartados. Animaciones con más del 50 % de frames muertos: ${d.mostlyDeadCount}.`,
      "",
    );
    for (const m of d.mostlyDead.slice(0, 15)) {
      L.push(`- \`${m.anim}\`: ${m.frames} frames, ${m.deadFrames} muertos`);
    }
    if (d.mostlyDead.length > 0) L.push("");
  }

  if (r.events) {
    const e = r.events;
    L.push("## 9.6 Eventos", "");
    L.push(
      `${e.files} ficheros. Llamadas del censo: ${e.census}. Sitios publicados ${e.published} + de frames muertos ${e.dead} + huérfanos ${e.orphan} = ${e.published + e.dead + e.orphan}. Ficheros que no cuadran: ${e.mismatches.length}. Tiempo ${e.seconds} s.`,
      "",
    );
    if (r.deadFrames) {
      L.push(
        `Eventos publicados por tipo en los \`meta.json.gz\`: ${Object.entries(
          r.deadFrames.publishedEvents,
        )
          .sort()
          .map(([k, n]) => `${k} ${n}`)
          .join(", ")}.`,
        "",
      );
    }
    for (const m of e.mismatches.slice(0, 20)) L.push(`- ${m}`);
    if (e.mismatches.length > 0) L.push("");
  }

  if (r.data) {
    L.push("## 9.7 Datos", "");
    const bad = r.data.checks.filter((c) => !c.ok);
    L.push(
      `${r.data.checks.length} recuentos comprobados (idiomas: ${r.data.langs.join(", ") || "ninguno"}); ${bad.length} distintos.`,
      "",
    );
    for (const c of bad) {
      L.push(`- ${c.name}: esperado ${c.expected}, hay ${c.actual}`);
    }
    if (bad.length > 0) L.push("");
  }

  if (r.mapParity) {
    L.push("## 9.7 Paridad de mapas disco/red (T4)", "");
    L.push(
      `Estado: **${r.mapParity.status}**. ${r.mapParity.reason}`,
      "",
      `Comando: \`${r.mapParity.command}\``,
      "",
    );
    for (const p of r.mapParity.problems) L.push(`- ${p}`);
    if (r.mapParity.problems.length > 0) L.push("");
  }

  if (r.repro) {
    const p = r.repro;
    L.push("## 9.8 Reproducibilidad", "");
    L.push(
      `Dos ejecuciones limpias de \`all\` (${p.limit === null ? "completo" : `muestra con --limit ${p.limit}`}). Ficheros: ${p.runs.map((x) => x.files).join(" y ")}; versión: ${p.runs.map((x) => x.version).join(" y ")}; tiempo: ${p.runs.map((x) => `${x.seconds} s`).join(" y ")}. Distintos: ${p.diff.changed.length}; solo en la 1: ${p.diff.onlyA.length}; solo en la 2: ${p.diff.onlyB.length}; fuentes distintas: ${p.diff.sourcesDiffer.length}.`,
      "",
    );
    for (const c of p.sample.slice(0, 20)) L.push(`- ${c.path}`);
    if (p.sample.length > 0) L.push("");
  }

  if (r.budget) {
    L.push("## 9.9 Presupuesto de tamaño", "");
    L.push(
      `MiB como en \`mb()\` del pipeline. Falla una categoría que supera su objetivo en más de un ${pct(r.budget.tolerance, 0)}.`,
      "",
      "| Categoría | Medido | A §9.9 | Provisional | Objetivo vigente | Sobre A §9.9 | Estado |",
      "|---|---|---|---|---|---|---|",
    );
    for (const b of r.budget.rows) {
      L.push(
        row([
          b.name,
          mib(b.mib),
          mib(b.target),
          b.provisional === null ? "-" : mib(b.provisional),
          mib(b.objective),
          `${b.overTarget >= 0 ? "+" : ""}${pct(b.overTarget)}`,
          b.fails ? "FALLO" : "OK",
        ]),
      );
    }
    L.push("");
  }

  if (r.levers) {
    const l = r.levers;
    L.push("## Palancas de tamaño medidas", "");
    L.push(
      "Ahorro estimado en MiB por categoría (positivo = baja). Calidad y escala de WebP no se han cambiado: las cifras salen de recodificar una muestra de páginas y extrapolar.",
      "",
      "| Categoría | MiB | WebP | JSON | q85 | q80 | q80 + alfa 90 | Escala 1 | Brotli | Deduplicación |",
      "|---|---|---|---|---|---|---|---|---|---|",
    );
    const f = (v: number | undefined): string =>
      v === undefined ? "-" : v.toFixed(1);
    for (const x of l.rows) {
      L.push(
        row([
          x.category,
          x.mib.toFixed(1),
          x.webpMib.toFixed(1),
          x.jsonMib.toFixed(1),
          f(x.saving.q85),
          f(x.saving.q80),
          f(x.saving.q80a90),
          f(x.saving.scale1),
          f(x.saving.brotli),
          f(x.saving.dedupe),
        ]),
      );
    }
    L.push("");
    for (const x of l.rows) {
      for (const n of x.notes) L.push(`- ${x.category}: ${n}`);
    }
    L.push("");
  }

  if (r.errors.length > 0) {
    L.push("## Errores de la etapa", "");
    for (const e of r.errors) L.push(`- ${e}`);
    L.push("");
  }
  return `${L.join("\n")}\n`;
}

export function writeReport(buildDir: string, r: VerifyReport): void {
  ensureDir(buildDir);
  fs.writeFileSync(
    path.join(buildDir, "verify-report.json"),
    stableStringifyPretty(r),
  );
  fs.writeFileSync(path.join(buildDir, "verify-report.md"), renderMarkdown(r));
}
