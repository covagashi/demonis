/**
 * Etapa `pnpm pipeline verify` (sprint 10): ejecuta la batería de A §9 sobre `assets-out/` y escribe
 * `BUILD/verify-report.{json,md}` y los pares de imágenes de `BUILD/review/verify/`.
 *
 *   pnpm pipeline verify                    todos los tests salvo 9.8 (lento)
 *   pnpm pipeline verify --tests 9.2,9.9    solo esos tests
 *   pnpm pipeline verify --repro            añade 9.8: dos ejecuciones limpias de `all` (horas)
 *   pnpm pipeline verify --repro --limit 20 9.8 sobre una muestra (`all --limit 20`)
 *   pnpm pipeline verify --levers           mide las palancas de tamaño (recodifica una muestra)
 *   pnpm pipeline verify --write-sample     regenera tools/pipeline/verify/sample.json y termina
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { PIPELINE_VERSION, type PipelinePaths } from "../config";
import { loadCensus } from "../shapes/icon-common";
import { ensureDir } from "../util/fs";
import { loadBudget, measureBudget } from "./budget";
import { checkCoverage } from "./coverage";
import { runDataChecks } from "./data";
import { eventAccounting, scanMetas } from "./events";
import { loadKnown } from "./known";
import { measureLevers } from "./levers";
import { runMapParity } from "./map-parity";
import { runOracle } from "./oracle";
import { type TestResult, type VerifyReport, writeReport } from "./report";
import { compareManifests, readManifest, runRepro } from "./repro";
import { buildSample, loadSample, SAMPLE_PATH, saveSample } from "./sample";
import { runSanity } from "./sanity";

export interface VerifyOpts {
  jobs: number;
  /** `9.2,9.9`: solo esos tests (por defecto, todos salvo 9.8) */
  tests?: string;
  repro?: boolean;
  /** con `repro`: `all --limit N` */
  limit?: number;
  /** directorio de trabajo de 9.8 (por defecto, uno temporal) */
  reproDir?: string;
  levers?: boolean;
  writeSample?: boolean;
  /** `<salidaA>,<salidaB>`: 9.8 sobre dos salidas completas ya construidas en limpio (sin relanzar `all`) */
  reproCompare?: string;
  /** no lanzar el e2e de paridad aunque haya servidor */
  noE2e?: boolean;
}

const ALL_TESTS = ["9.1", "9.2", "9.4", "9.5", "9.6", "9.7", "9.9"];

export async function stageVerify(
  paths: PipelinePaths,
  opts: VerifyOpts,
): Promise<{ code: number; report: VerifyReport }> {
  const t0 = Date.now();
  if (opts.writeSample) {
    const s = buildSample(paths);
    saveSample(s);
    console.log(
      `verify: muestra escrita en ${path.relative(process.cwd(), SAMPLE_PATH)} (sprites ${s.sprites.length}, suelos ${s.ground.length}, objetos ${s.object.length}, iconos ${s.icons.length}, artworks ${s.artworks.length})`,
    );
    return {
      code: 0,
      report: emptyReport(paths),
    };
  }
  const want = new Set(
    opts.tests !== undefined
      ? opts.tests.split(",").map((s) => s.trim())
      : [...ALL_TESTS, ...(opts.repro ? ["9.8"] : [])],
  );
  const report = emptyReport(paths);
  // con `--tests`, el informe anterior se conserva y solo se sustituyen las pruebas ejecutadas
  let prior: VerifyReport | undefined;
  if (opts.tests !== undefined) {
    try {
      prior = JSON.parse(
        fs.readFileSync(path.join(paths.build, "verify-report.json"), "utf8"),
      ) as VerifyReport;
      Object.assign(report, { ...prior, tests: [], errors: [], ok: false });
    } catch {
      prior = undefined;
    }
  }
  const known = loadKnown();
  const log = (m: string): void => console.log(`verify: ${m}`);
  const tests: TestResult[] = [];
  const push = (t: TestResult): void => {
    tests.push(t);
    console.log(`verify ${t.id}: ${t.status}  ${t.detail}`);
  };
  const guard = async (
    id: string,
    name: string,
    fn: () => Promise<void>,
  ): Promise<void> => {
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? (e.stack ?? e.message) : String(e);
      report.errors.push(`${id}: ${msg.split("\n").slice(0, 4).join(" / ")}`);
      push({ id, name, status: "ERROR", detail: msg.split("\n")[0] as string });
    }
  };

  const census = (): ReturnType<typeof loadCensus> => loadCensus(paths);
  let sanityTextures:
    | Record<string, { area: number; duplicateArea: number }>
    | undefined;
  let identical: { files: number; bytes: number } | undefined;

  if (want.has("9.1")) {
    await guard("9.1", "Cobertura", async () => {
      const c = checkCoverage(paths, census());
      report.coverage = c;
      push({
        id: "9.1",
        name: "Cobertura",
        status: c.ok ? "OK" : "FALLO",
        detail: `${c.checked} salidas comprobadas, ${c.missing.length} ausentes`,
      });
    });
  }

  if (want.has("9.2")) {
    await guard("9.2", "Oráculo FFDec", async () => {
      const sample = loadSample();
      const reviewDir = path.join(paths.build, "review", "verify");
      fs.rmSync(reviewDir, { recursive: true, force: true });
      ensureDir(reviewDir);
      let n = 0;
      const o = await runOracle(paths, sample, {
        crossArakne: true,
        known,
        reviewDir,
        log: (c) => {
          n++;
          if (n % 100 === 0) log(`oráculo: ${n} casos`);
          if (c.status === "error") log(`oráculo: ${c.id}: ${c.note}`);
        },
      });
      report.oracle = o;
      push({
        id: "9.2",
        name: "Oráculo FFDec",
        status: o.ok ? "OK" : "FALLO",
        detail: `${o.atOrAbove}/${o.total} casos sobre el umbral de su categoría (${(o.rate * 100).toFixed(1)} %), ${o.cases.filter((c) => c.status === "known").length} firmados, ${o.unlisted} fuera de umbral sin listar`,
      });
    });
  }

  if (want.has("9.4")) {
    await guard("9.4", "Sanidad global", async () => {
      const s = await runSanity(paths, { known, log });
      report.sanity = s;
      sanityTextures = Object.fromEntries(
        Object.entries(s.byCategory).map(([k, v]) => [
          k,
          { area: v.area, duplicateArea: v.duplicateArea },
        ]),
      );
      identical = s.duplicateFiles;
      push({
        id: "9.4",
        name: "Sanidad global",
        status: s.ok ? "OK" : "FALLO",
        detail: `${s.textures} texturas, ${s.failureCount} fallos sin listar, ${s.knownCount} en excepciones, ${s.explainedCount} explicadas`,
      });
    });
  }

  if (want.has("9.5") || want.has("9.6")) {
    await guard("9.5", "Frames muertos", async () => {
      const d = scanMetas(paths);
      report.deadFrames = d;
      if (want.has("9.5")) {
        push({
          id: "9.5",
          name: "Frames muertos",
          status: "INFORMATIVO",
          detail: `${d.deadFrames} frames muertos en ${d.animations} animaciones; ${d.mostlyDeadCount} con más del 50 %`,
        });
      }
    });
  }
  if (want.has("9.6")) {
    await guard("9.6", "Eventos", async () => {
      const e = await eventAccounting(paths, census(), { log });
      report.events = e;
      const ok =
        e.mismatches.length === 0 &&
        e.census === e.published + e.dead + e.orphan;
      push({
        id: "9.6",
        name: "Eventos",
        status: ok ? "OK" : "FALLO",
        detail: `censo ${e.census} = publicados ${e.published} + muertos ${e.dead} + huérfanos ${e.orphan}; ${e.mismatches.length} ficheros no cuadran`,
      });
    });
  }

  if (want.has("9.7")) {
    await guard("9.7", "Datos", async () => {
      const d = runDataChecks(paths);
      report.data = d;
      push({
        id: "9.7",
        name: "Datos",
        status: d.ok ? "OK" : "FALLO",
        detail: `${d.checks.filter((c) => c.ok).length}/${d.checks.length} recuentos iguales`,
      });
    });
    await guard("9.7-red", "Paridad de mapas disco/red", async () => {
      const m = await runMapParity(paths, { run: !opts.noE2e });
      report.mapParity = m;
      push({
        id: "9.7-red",
        name: "Paridad de mapas disco/red",
        status:
          m.status === "OK"
            ? "OK"
            : m.status === "FALLO"
              ? "FALLO"
              : "PENDIENTE",
        detail:
          m.status === "PENDIENTE"
            ? `PENDIENTE-SERVIDOR: ${m.command}`
            : (m.reason.split("\n")[0] as string),
      });
    });
  }

  if (opts.reproCompare !== undefined) {
    await guard("9.8", "Reproducibilidad", async () => {
      const [a, b] = (opts.reproCompare as string).split(",") as [
        string,
        string,
      ];
      const ma = readManifest(path.resolve(a));
      const mb = readManifest(path.resolve(b));
      const diff = compareManifests(ma, mb);
      report.repro = {
        runs: [ma, mb].map((m, i) => ({
          out: path.resolve(i === 0 ? a : b),
          cache: "",
          seconds: 0,
          code: 0,
          files: Object.keys(m.files).length,
          version: m.version,
        })),
        diff,
        limit: null,
        sample: diff.changed.slice(0, 50),
        ok: diff.identical,
      };
      push({
        id: "9.8",
        name: "Reproducibilidad",
        status: diff.identical ? "OK" : "FALLO",
        detail: `dos salidas completas construidas en limpio: ${diff.changed.length} ficheros distintos, ${diff.onlyA.length + diff.onlyB.length} en solo una`,
      });
    });
  } else if (want.has("9.8")) {
    await guard("9.8", "Reproducibilidad", async () => {
      const r = await runRepro({
        workDir:
          opts.reproDir ?? fs.mkdtempSync(path.join(os.tmpdir(), "dc-repro-")),
        jobs: opts.jobs,
        ...(opts.limit !== undefined ? { limit: opts.limit } : {}),
        log,
      });
      report.repro = r;
      push({
        id: "9.8",
        name: "Reproducibilidad",
        status: r.ok ? "OK" : "FALLO",
        detail: `${r.limit === null ? "completo" : `muestra --limit ${r.limit}`}: ${r.diff.changed.length} ficheros distintos, ${r.diff.onlyA.length + r.diff.onlyB.length} en solo una ejecución`,
      });
    });
  } else if (!prior?.tests.some((t) => t.id === "9.8")) {
    tests.push({
      id: "9.8",
      name: "Reproducibilidad",
      status: "NO EJECUTADO",
      detail:
        "lento: `pnpm pipeline verify --repro` (o `--repro --limit N` sobre una muestra)",
    });
  }

  if (want.has("9.9")) {
    await guard("9.9", "Presupuesto de tamaño", async () => {
      const budget = loadBudget();
      const { rows } = measureBudget(paths, budget);
      report.budget = { rows, tolerance: budget.tolerance };
      const fails = rows.filter((r) => r.fails);
      push({
        id: "9.9",
        name: "Presupuesto de tamaño",
        status: fails.length === 0 ? "OK" : "FALLO",
        detail:
          fails.length === 0
            ? "todas las categorías dentro del objetivo +10 %"
            : `superan el objetivo +10 %: ${fails.map((f) => `${f.id} ${f.mib.toFixed(0)} MiB (objetivo ${f.objective})`).join(", ")}`,
      });
      if (opts.levers) {
        log("midiendo palancas de tamaño (recodifica una muestra de páginas)");
        report.levers = await measureLevers(paths, budget, {
          ...(sanityTextures ? { textureDup: sanityTextures } : {}),
          ...(identical ? { identicalFiles: identical } : {}),
          log,
        });
      }
    });
  }

  const order = [
    "9.1",
    "9.2",
    "9.4",
    "9.5",
    "9.6",
    "9.7",
    "9.7-red",
    "9.8",
    "9.9",
  ];
  const byId = new Map<string, TestResult>();
  for (const t of prior?.tests ?? []) byId.set(t.id, t);
  for (const t of tests) byId.set(t.id, t);
  const merged = [...byId.values()].sort(
    (a, b) => order.indexOf(a.id) - order.indexOf(b.id),
  );
  tests.length = 0;
  tests.push(...merged);
  report.tests = tests;
  // INFORMATIVO, PENDIENTE y NO EJECUTADO no fallan; FALLO y ERROR sí
  report.ok = tests.every((t) => t.status !== "FALLO" && t.status !== "ERROR");
  writeReport(paths.build, report);
  console.log(
    `verify: ${report.ok ? "OK" : "FALLO"} (${tests.filter((t) => t.status === "FALLO" || t.status === "ERROR").length} pruebas con fallo, ${Math.round((Date.now() - t0) / 1000)} s); informe en ${path.relative(process.cwd(), path.join(paths.build, "verify-report.md"))}`,
  );
  return { code: report.ok ? 0 : 1, report };
}

function emptyReport(paths: PipelinePaths): VerifyReport {
  let outVersion: string | null = null;
  try {
    outVersion = (
      JSON.parse(
        fs.readFileSync(path.join(paths.out, "manifest.json"), "utf8"),
      ) as {
        version: string;
      }
    ).version;
  } catch {
    // sin publicar todavía
  }
  return {
    schema: 1,
    pipelineVersion: PIPELINE_VERSION,
    outVersion,
    tests: [],
    ok: false,
    errors: [],
  };
}
