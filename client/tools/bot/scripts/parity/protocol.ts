/**
 * parity [--check]  (sprint 32, T1, paso 4)
 *
 * Tabla de paridad del protocolo: cruza los catálogos de referencia (`docs/parity/*-packets.json`,
 * generados por `catalog.ts` desde P §4, P §5 y D §1) con `PACKET_TABLE`, `OUT_REGISTRY`, los
 * goldens (`fixtures/golden/**`) y los escenarios (`fixtures/scenarios/**`), y escribe
 * `docs/parity/protocol.md`. Se ejecuta con `pnpm parity`.
 *
 * Estados de una fila (ver el sprint 32, «Estados de una fila de paridad»):
 * - `excluido`: hay una exclusión con motivo en `docs/parity/exclusions.json`.
 * - `desconocido`: alguna línea de golden o escenario que cae en la fila acaba en `unknown`.
 * - `falta`: ningún parser (S->C) ni emisor (C->S) cubre el prefijo.
 * - `sinGolden`: hay parser o emisor pero ninguna línea de golden empieza por el prefijo.
 * - `ok`: parser o emisor y al menos un golden. Se da por hecho que toda entrada de `PACKET_TABLE`
 *   y de `OUT_REGISTRY` tiene su test (regla 9 de `client/AGENTS.md`; lo comprueban los tests de
 *   `packages/protocol`).
 *
 * Un prefijo del catálogo y uno del registro «se corresponden» si uno es prefijo del otro. Cada
 * línea de golden se asigna a la fila de su dirección con el prefijo más largo que la abre.
 *
 * Código de salida: 1 si hay filas `falta` o `desconocido` sin excluir, líneas `unknown` que no
 * caen en ninguna fila o exclusiones sin motivo; 0 si no. La decisión de gravedades y de qué se
 * excluye es de T3 (OPUS); este script solo cuenta. Las exclusiones llevan `signedBy: null` hasta
 * que el usuario las firma (T7).
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  DEFAULT_PARSE_CONTEXT,
  type FixtureRecord,
  isPolicyLine,
  OUT_REGISTRY,
  PACKET_TABLE,
  type ParseContext,
  parseRecord,
  parseServer,
} from "@dc/protocol";

import { buildCatalog, type CatalogRow, type Dir } from "./catalog";

const REPO_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
);

export type ParityState =
  | "ok"
  | "sinGolden"
  | "falta"
  | "excluido"
  | "desconocido";

const STATES: readonly ParityState[] = [
  "ok",
  "sinGolden",
  "falta",
  "excluido",
  "desconocido",
];

export interface Exclusion {
  prefix: string;
  dir: Dir;
  reason: string;
  /** Firma del usuario (T7); `null` mientras no la haya. */
  signedBy: string | null;
}

/** Una línea de captura con el fichero del que sale. */
export interface CaptureLine {
  dir: Dir;
  line: string;
  /** Ruta relativa a `fixtures/`. */
  file: string;
  /** `golden` o `scenario`. */
  source: "golden" | "scenario";
  /** Resultado de `parseServer` (solo para `dir: in`). */
  kind: string | null;
}

export interface ParityInputs {
  server: readonly CatalogRow[];
  client: readonly CatalogRow[];
  exclusions: readonly Exclusion[];
  /** Entradas de `PACKET_TABLE` (prefijo y kind). */
  entries: readonly { prefix: string; kind: string }[];
  /** `OUT_REGISTRY`. */
  emitters: readonly { path: string; prefix: string }[];
  captures: readonly CaptureLine[];
}

export interface ParityRow {
  prefix: string;
  dir: Dir;
  family: string;
  java: string;
  /** Kinds o emisores que lo cubren. */
  impl: string[];
  goldens: number;
  state: ParityState;
}

export interface ParityResult {
  rows: ParityRow[];
  /** Líneas `unknown` de goldens y escenarios que no caen en ninguna fila del catálogo. */
  strayUnknown: { prefix: string; dir: Dir; count: number }[];
  errors: string[];
  exitCode: 0 | 1;
  markdown: string;
}

function related(a: string, b: string): boolean {
  return a !== "" && b !== "" && (a.startsWith(b) || b.startsWith(a));
}

/** Fila de la dirección con el prefijo más largo que abre la línea; `null` si ninguna. */
function assignRow(
  rows: readonly ParityRow[],
  dir: Dir,
  line: string,
): ParityRow | null {
  let best: ParityRow | null = null;
  for (const row of rows) {
    if (row.dir !== dir || !line.startsWith(row.prefix)) continue;
    if (best === null || row.prefix.length > best.prefix.length) best = row;
  }
  return best;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function abbreviate(items: readonly string[]): string {
  if (items.length === 0) return "-";
  const head = items.slice(0, 3).join(", ");
  return items.length > 3 ? `${head} +${items.length - 3}` : head;
}

/** Núcleo puro: entradas -> filas, errores, código de salida y Markdown. */
export function computeParity(inputs: ParityInputs): ParityResult {
  const errors: string[] = [];
  const excl = new Map<string, Exclusion>();
  for (const e of inputs.exclusions) {
    if (typeof e.reason !== "string" || e.reason.trim() === "") {
      errors.push(`exclusión sin motivo: ${e.dir} ${e.prefix}`);
    }
    excl.set(`${e.dir}\u0000${e.prefix}`, e);
  }

  const rows: ParityRow[] = [];
  for (const [dir, catalog] of [
    ["in", inputs.server],
    ["out", inputs.client],
  ] as const) {
    for (const c of catalog) {
      const impl =
        dir === "in"
          ? [
              ...new Set(
                inputs.entries
                  .filter((e) => related(e.prefix, c.prefix))
                  .map((e) => e.kind),
              ),
            ]
          : inputs.emitters
              .filter((e) => related(e.prefix, c.prefix))
              .map((e) => e.path);
      rows.push({
        prefix: c.prefix,
        dir,
        family: c.family,
        java: c.java,
        impl: impl.sort(cmp),
        goldens: 0,
        state: "falta",
      });
    }
  }

  // Líneas de captura a filas.
  const unknownByRow = new Map<ParityRow, number>();
  const stray = new Map<string, number>();
  for (const cap of inputs.captures) {
    const row = assignRow(rows, cap.dir, cap.line);
    if (row !== null && cap.source === "golden") row.goldens += 1;
    if (cap.kind === "unknown") {
      if (row === null) {
        const key = `${cap.dir}\u0000${cap.line.slice(0, 3)}`;
        stray.set(key, (stray.get(key) ?? 0) + 1);
      } else {
        unknownByRow.set(row, (unknownByRow.get(row) ?? 0) + 1);
      }
    }
  }

  const usedExclusions = new Set<string>();
  for (const row of rows) {
    const key = `${row.dir}\u0000${row.prefix}`;
    if (excl.has(key)) {
      usedExclusions.add(key);
      row.state = "excluido";
    } else if (unknownByRow.has(row)) {
      row.state = "desconocido";
    } else if (row.impl.length === 0) {
      row.state = "falta";
    } else {
      row.state = row.goldens > 0 ? "ok" : "sinGolden";
    }
  }
  rows.sort(
    (a, b) =>
      cmp(a.family, b.family) || cmp(a.prefix, b.prefix) || cmp(a.dir, b.dir),
  );

  const strayUnknown = [...stray.entries()]
    .map(([key, count]) => {
      const [dir, prefix] = key.split("\u0000") as [Dir, string];
      return { prefix, dir, count };
    })
    .sort((a, b) => cmp(a.prefix, b.prefix) || cmp(a.dir, b.dir));

  const blocking = rows.filter(
    (r) => r.state === "falta" || r.state === "desconocido",
  );
  if (blocking.length > 0) {
    errors.push(`${blocking.length} filas falta o desconocido sin excluir`);
  }
  if (strayUnknown.length > 0) {
    errors.push(
      `${strayUnknown.length} prefijos unknown sin fila en el catálogo`,
    );
  }
  const orphanExclusions = inputs.exclusions.filter(
    (e) => !usedExclusions.has(`${e.dir}\u0000${e.prefix}`),
  );

  return {
    rows,
    strayUnknown,
    errors,
    exitCode: errors.length > 0 ? 1 : 0,
    markdown: renderMarkdown(
      rows,
      strayUnknown,
      inputs.exclusions,
      orphanExclusions,
    ),
  };
}

function dirLabel(dir: Dir): string {
  return dir === "in" ? "S→C" : "C→S";
}

function renderMarkdown(
  rows: readonly ParityRow[],
  stray: readonly { prefix: string; dir: Dir; count: number }[],
  exclusions: readonly Exclusion[],
  orphans: readonly Exclusion[],
): string {
  const out: string[] = [];
  out.push("# Paridad de protocolo");
  out.push("");
  out.push(
    "Generado por `pnpm parity` (`tools/bot/scripts/parity/protocol.ts`). No se edita a mano: se regenera.",
  );
  out.push("");
  out.push(
    "Cruza los catálogos `server-packets.json` y `client-packets.json` (tablas de P §4, P §5 y D §1) con `PACKET_TABLE`, `OUT_REGISTRY`, `fixtures/golden/**` y `fixtures/scenarios/**`. Estados: `ok` (parser o emisor y golden), `sinGolden` (implementado sin captura), `falta` (sin parser ni emisor), `excluido` (ver `exclusions.json`), `desconocido` (línea `unknown` en una captura).",
  );
  out.push("");
  const families = [...new Set(rows.map((r) => r.family))].sort(cmp);

  out.push("## Resumen");
  out.push("");
  out.push(`| Familia | ${STATES.join(" | ")} | total |`);
  out.push(`|---|${STATES.map(() => "---:").join("|")}|---:|`);
  const totals = new Map<ParityState, number>();
  for (const family of families) {
    const own = rows.filter((r) => r.family === family);
    const counts = STATES.map((s) => own.filter((r) => r.state === s).length);
    STATES.forEach((s, i) => {
      totals.set(s, (totals.get(s) ?? 0) + (counts[i] ?? 0));
    });
    out.push(`| ${family} | ${counts.join(" | ")} | ${own.length} |`);
  }
  out.push(
    `| **total** | ${STATES.map((s) => totals.get(s) ?? 0).join(" | ")} | ${rows.length} |`,
  );
  out.push("");
  out.push(
    `Resumen por familia: ${families
      .map((f) => {
        const own = rows.filter((r) => r.family === f);
        return `${f}: ${STATES.map((s) => `${own.filter((r) => r.state === s).length} ${s}`).join("/")}`;
      })
      .join("; ")}.`,
  );
  out.push("");

  for (const family of families) {
    out.push(`## ${family}`);
    out.push("");
    out.push("| Prefijo | Dir | Java | Parser o emisor | Goldens | Estado |");
    out.push("|---|---|---|---|---:|---|");
    for (const r of rows.filter((x) => x.family === family)) {
      out.push(
        `| \`${r.prefix}\` | ${dirLabel(r.dir)} | ${r.java === "" ? "-" : `\`${r.java}\``} | ${abbreviate(r.impl)} | ${r.goldens} | ${r.state} |`,
      );
    }
    out.push("");
  }

  out.push("## Exclusiones");
  out.push("");
  if (exclusions.length === 0) {
    out.push("Ninguna.");
  } else {
    out.push("| Prefijo | Dir | Motivo | Firma |");
    out.push("|---|---|---|---|");
    for (const e of [...exclusions].sort(
      (a, b) => cmp(a.prefix, b.prefix) || cmp(a.dir, b.dir),
    )) {
      out.push(
        `| \`${e.prefix}\` | ${dirLabel(e.dir)} | ${e.reason} | ${e.signedBy ?? "sin firmar"} |`,
      );
    }
  }
  out.push("");
  if (orphans.length > 0) {
    out.push(
      `Exclusiones sin fila en el catálogo: ${orphans.map((e) => `\`${e.prefix}\` (${dirLabel(e.dir)})`).join(", ")}.`,
    );
    out.push("");
  }
  out.push("## Líneas unknown sin fila");
  out.push("");
  if (stray.length === 0) {
    out.push("Ninguna.");
  } else {
    out.push("| Primeros 3 caracteres | Dir | Líneas |");
    out.push("|---|---|---:|");
    for (const s of stray) {
      out.push(`| \`${s.prefix}\` | ${dirLabel(s.dir)} | ${s.count} |`);
    }
  }
  out.push("");
  return out.join("\n");
}

// ---------------------------------------------------------------------------------------------
// Lectura de ficheros

function walk(dir: string, ext: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full, ext));
    else if (entry.name.endsWith(ext)) found.push(full);
  }
  return found.sort(cmp);
}

/** Contexto de parseo que mantiene la sesión: pelea y tipo de intercambio (como `harness.ts`). */
function parseWithContext(
  records: readonly FixtureRecord[],
): CaptureLineParsed[] {
  let fighting = false;
  let exchangeType: number | undefined;
  const parsed: CaptureLineParsed[] = [];
  for (const r of records) {
    if (r.dir !== "in") {
      parsed.push({ dir: "out", line: r.line, kind: null });
      continue;
    }
    if (isPolicyLine(r.line)) continue;
    const ctx: ParseContext =
      exchangeType === undefined
        ? { ...DEFAULT_PARSE_CONTEXT, fighting }
        : { ...DEFAULT_PARSE_CONTEXT, fighting, exchangeType };
    const packet = parseServer(r.line, ctx);
    parsed.push({ dir: "in", line: r.line, kind: packet.kind });
    if (packet.kind === "exchange.create") exchangeType = packet.type;
    else if (packet.kind === "exchange.leave") exchangeType = undefined;
    if (packet.kind === "fight.join") fighting = true;
    else if (packet.kind === "map.data" || packet.kind === "fight.leave") {
      fighting = false;
    }
  }
  return parsed;
}

interface CaptureLineParsed {
  dir: Dir;
  line: string;
  kind: string | null;
}

export function readCaptures(fixturesDir: string): CaptureLine[] {
  const captures: CaptureLine[] = [];
  for (const source of ["golden", "scenario"] as const) {
    const base = join(
      fixturesDir,
      source === "golden" ? "golden" : "scenarios",
    );
    for (const file of walk(base, ".jsonl")) {
      const records = readFileSync(file, "utf8")
        .split("\n")
        .map((l) => l.replace(/\r$/, ""))
        .filter((l) => l.trim() !== "")
        .map((l) => parseRecord(l));
      for (const p of parseWithContext(records)) {
        captures.push({
          ...p,
          file: relative(fixturesDir, file),
          source,
        });
      }
    }
  }
  return captures;
}

export function loadExclusions(path: string): Exclusion[] {
  if (!existsSync(path)) return [];
  const value: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!Array.isArray(value)) throw new Error(`${path}: no es una lista`);
  return value.map((item: unknown, i) => {
    const o = item as Record<string, unknown>;
    if (
      typeof o.prefix !== "string" ||
      (o.dir !== "in" && o.dir !== "out") ||
      typeof o.reason !== "string" ||
      !(o.signedBy === null || typeof o.signedBy === "string")
    ) {
      throw new Error(`${path}: exclusión ${i} con forma inválida`);
    }
    return {
      prefix: o.prefix,
      dir: o.dir,
      reason: o.reason,
      signedBy: o.signedBy,
    };
  });
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export interface RunOptions {
  /** Raíz del cliente (`client/`). */
  root?: string;
  /** Carpeta de salida; por defecto `<root>/docs/parity`. */
  outDir?: string;
  /** No escribir ficheros. */
  noWrite?: boolean;
}

/** Genera catálogos y tabla; devuelve el resultado (el código de salida está en `exitCode`). */
export function runParity(options: RunOptions = {}): ParityResult {
  const root = options.root ?? REPO_ROOT;
  const outDir = options.outDir ?? join(root, "docs", "parity");
  const catalog = buildCatalog(
    readFileSync(join(root, "docs", "research", "01-protocolo.md"), "utf8"),
    readFileSync(
      join(root, "docs", "research", "02-funciones-demonis.md"),
      "utf8",
    ),
  );
  const exclusions = loadExclusions(
    join(root, "docs", "parity", "exclusions.json"),
  );
  const result = computeParity({
    server: catalog.server,
    client: catalog.client,
    exclusions,
    entries: PACKET_TABLE.map((e) => ({ prefix: e.prefix, kind: e.kind })),
    emitters: OUT_REGISTRY,
    captures: readCaptures(join(root, "fixtures")),
  });
  if (options.noWrite !== true) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, "server-packets.json"), json(catalog.server));
    writeFileSync(join(outDir, "client-packets.json"), json(catalog.client));
    writeFileSync(join(outDir, "protocol.md"), result.markdown);
  }
  return result;
}

export function main(
  argv: readonly string[],
  log: (l: string) => void = console.log,
): number {
  let noWrite = false;
  for (const a of argv) {
    if (a === "--check") noWrite = true;
    else if (a !== "--") throw new Error(`argumento desconocido: ${a}`);
  }
  const result = runParity({ noWrite });
  const count = (s: ParityState) =>
    result.rows.filter((r) => r.state === s).length;
  log(
    `parity: ${result.rows.length} filas; ${STATES.map((s) => `${count(s)} ${s}`).join(", ")}`,
  );
  for (const row of result.rows) {
    if (row.state === "falta" || row.state === "desconocido") {
      log(`  ${row.state} ${dirLabel(row.dir)} ${row.prefix} (${row.family})`);
    }
  }
  for (const s of result.strayUnknown) {
    log(`  unknown sin fila ${dirLabel(s.dir)} ${s.prefix} x${s.count}`);
  }
  for (const e of result.errors) log(`error: ${e}`);
  return result.exitCode;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (e: unknown) {
    console.error(`error: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  }
}
