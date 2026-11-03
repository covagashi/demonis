/**
 * path-parity <carpeta de capturas> [--min <n>] (sprint 11 T6).
 *
 * Compara los caminos que envió el cliente Flash (`GA001<bloques>`, capturas del oráculo en
 * `fixtures/golden/move/*.jsonl`, formato C9) con los que calcula `findPath` + `encodePath` desde
 * la misma celda de origen al mismo destino y con el mismo modo (`AR`: 8 direcciones solo si
 * `restrictions & 0x2000`). La celda de origen sale del eco del servidor
 * (`GA<id>;1;<actor>;a<origen><bloques>`, `GameClient.java:6782-6791`), que es la posición real
 * del personaje cuando se aceptó el movimiento.
 *
 * Salida: `exact=<n> sameLength=<m> mismatches=<k>`. `exact` = misma cadena de bloques;
 * `sameLength` = otro camino con los mismos pasos (diferencia de desempate de `findPath`, se
 * lista); `mismatches` = longitud distinta, camino imposible o `findPath` sin solución (se
 * listan). Criterio del sprint: 0 discrepancias de longitud y al menos `--min` (20) muestras.
 * Se ignoran los movimientos en pelea (necesitan los PM) y los rechazados con `GA;0`.
 *
 * Código de salida: 0 criterio cumplido, 1 hay discrepancias, 3 faltan muestras (BLOQUEADO
 * parcial: se pide una sesión del oráculo, ver el informe del sprint 11).
 *
 * Se ejecuta con tsx: `pnpm exec tsx tools/bot/scripts/path-parity.ts fixtures/golden/move`.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  cellToCode,
  codeToCell,
  decodeMapData,
  decodePath,
  decryptMapData,
  encodePath,
  expandPath,
  findPath,
  type PathMap,
  RESTRICTION_ALL_DIRECTIONS,
} from "@dc/game-core/rules";
import { type FixtureRecord, parseRecord } from "@dc/protocol";

const REPO_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);

export type MapLoader = (mapId: number) => PathMap | null;

/** Un `GA001` del cliente Flash emparejado con el eco del servidor. */
export interface MoveSample {
  file: string;
  /** Índice del registro del `GA001` dentro del fichero. */
  index: number;
  mapId: number;
  from: number;
  /** Bloques enviados por el cliente (sin origen). */
  blocks: string;
  canMoveAllDirections: boolean;
}

export interface ParityVerdict {
  kind: "exact" | "sameLength" | "mismatch";
  sample: MoveSample;
  /** Lo que calcula `findPath` (bloques) o la razón del fallo. */
  mine: string;
  detail?: string;
}

export interface ParityReport {
  samples: number;
  exact: number;
  sameLength: number;
  mismatches: number;
  skippedFight: number;
  skippedRejected: number;
  skippedNoMap: number;
  verdicts: ParityVerdict[];
}

const ECHO = /^GA\d+;1;(-?\d+);a(.{2})(.*)$/;

/**
 * Recorre los registros de una captura y devuelve los `GA001` aceptados fuera de pelea.
 * Estado por sesión (`s`): id del personaje (`ASK`), mapa (`GDM` corto), restricciones (`AR`) y
 * pelea (`GJK` con estado >= 2 hasta `GE`).
 */
export function extractSamples(
  file: string,
  records: readonly FixtureRecord[],
  skipped = { fight: 0, rejected: 0 },
): MoveSample[] {
  interface Per {
    myId: number | null;
    mapId: number | null;
    restrictions: number;
    fight: boolean;
    pending: { index: number; blocks: string } | null;
  }
  const per = new Map<string, Per>();
  const state = (s: string): Per => {
    let p = per.get(s);
    if (p === undefined) {
      p = {
        myId: null,
        mapId: null,
        restrictions: 0,
        fight: false,
        pending: null,
      };
      per.set(s, p);
    }
    return p;
  };
  const out: MoveSample[] = [];
  records.forEach((rec, index) => {
    const p = state(rec.s);
    const line = rec.line;
    if (rec.dir === "out") {
      if (line.startsWith("GA001")) {
        if (p.fight) skipped.fight++;
        else p.pending = { index, blocks: line.slice(5) };
      }
      return;
    }
    // in
    if (line.startsWith("ASK|")) {
      p.myId = Number(line.split("|")[1]);
    } else if (line.startsWith("GDM|") && line.split("|").length === 4) {
      p.mapId = Number(line.split("|")[1]);
    } else if (/^AR[0-9a-zA-Z]+$/.test(line)) {
      p.restrictions = Number.parseInt(line.slice(2), 36);
    } else if (/^GJK[2-9]/.test(line)) {
      p.fight = true;
    } else if (line.startsWith("GE")) {
      p.fight = false;
    } else if (line === "GA;0") {
      if (p.pending !== null) skipped.rejected++;
      p.pending = null;
    } else {
      const m = ECHO.exec(line);
      if (m !== null && p.pending !== null && Number(m[1]) === p.myId) {
        const from = codeToCell(m[2] as string);
        if (p.mapId !== null && !Number.isNaN(from)) {
          out.push({
            file,
            index: p.pending.index,
            mapId: p.mapId,
            from,
            blocks: p.pending.blocks,
            canMoveAllDirections:
              (p.restrictions & RESTRICTION_ALL_DIRECTIONS) !== 0,
          });
        }
        p.pending = null;
      }
    }
  });
  return out;
}

/** Compara una muestra con `findPath` + `encodePath`. */
export function compareSample(sample: MoveSample, map: PathMap): ParityVerdict {
  const steps = decodePath(sample.blocks);
  const last = steps[steps.length - 1];
  if (last === undefined) {
    return { kind: "mismatch", sample, mine: "", detail: "bloques ilegibles" };
  }
  const recorded = expandPath(
    [{ dir: 0, cell: sample.from }, ...steps],
    map.width,
    map.cellCount,
  );
  const mine = findPath(map, sample.from, last.cell, {
    fight: false,
    diagonals: sample.canMoveAllDirections,
  });
  if (mine === null) {
    return {
      kind: "mismatch",
      sample,
      mine: "(sin camino)",
      detail: "findPath no encuentra camino",
    };
  }
  const mineBlocks = encodePath([sample.from, ...mine], map.width);
  if (mineBlocks === sample.blocks) {
    return { kind: "exact", sample, mine: mineBlocks };
  }
  if (recorded === null) {
    return {
      kind: "mismatch",
      sample,
      mine: mineBlocks,
      detail: "el camino grabado no se puede expandir",
    };
  }
  const recordedSteps = recorded.length - 1;
  if (recordedSteps === mine.length) {
    return { kind: "sameLength", sample, mine: mineBlocks };
  }
  return {
    kind: "mismatch",
    sample,
    mine: mineBlocks,
    detail: `grabado ${recordedSteps} pasos, findPath ${mine.length}`,
  };
}

/** Informe completo sobre los registros de varias capturas. */
export function buildReport(
  files: ReadonlyMap<string, readonly FixtureRecord[]>,
  loadMap: MapLoader,
): ParityReport {
  const skipped = { fight: 0, rejected: 0 };
  const report: ParityReport = {
    samples: 0,
    exact: 0,
    sameLength: 0,
    mismatches: 0,
    skippedFight: 0,
    skippedRejected: 0,
    skippedNoMap: 0,
    verdicts: [],
  };
  const maps = new Map<number, PathMap | null>();
  for (const [file, records] of files) {
    for (const sample of extractSamples(file, records, skipped)) {
      let map = maps.get(sample.mapId);
      if (map === undefined) {
        map = loadMap(sample.mapId);
        maps.set(sample.mapId, map);
      }
      if (map === null) {
        report.skippedNoMap++;
        continue;
      }
      const verdict = compareSample(sample, map);
      report.samples++;
      report.verdicts.push(verdict);
      if (verdict.kind === "exact") report.exact++;
      else if (verdict.kind === "sameLength") report.sameLength++;
      else report.mismatches++;
    }
  }
  report.skippedFight = skipped.fight;
  report.skippedRejected = skipped.rejected;
  return report;
}

/** Carga `fixtures/maps/<id>.json` (sprint 11 T1) y construye el mapa. */
export function fixtureMapLoader(
  dir = join(REPO_ROOT, "fixtures", "maps"),
): MapLoader {
  return (mapId) => {
    const file = join(dir, `${mapId}.json`);
    if (!existsSync(file)) return null;
    const fx = JSON.parse(readFileSync(file, "utf8")) as {
      width: number;
      mapDataHex: string;
      keyHex: string;
    };
    const cells = decodeMapData(decryptMapData(fx.mapDataHex, fx.keyHex));
    return { width: fx.width, cellCount: cells.length, cells };
  };
}

function readCaptures(dir: string): Map<string, FixtureRecord[]> {
  const files = new Map<string, FixtureRecord[]>();
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name.endsWith(".jsonl")) {
        files.set(
          p,
          readFileSync(p, "utf8")
            .split("\n")
            .filter((l) => l.trim() !== "")
            .map((l) => parseRecord(l)),
        );
      }
    }
  };
  walk(dir);
  return files;
}

function resolveDir(arg: string): string | null {
  for (const candidate of [resolve(arg), resolve(REPO_ROOT, arg)]) {
    if (existsSync(candidate) && statSync(candidate).isDirectory())
      return candidate;
  }
  return null;
}

export function formatReport(report: ParityReport): string[] {
  const lines: string[] = [];
  for (const v of report.verdicts) {
    if (v.kind === "exact") continue;
    const s = v.sample;
    lines.push(
      `${v.kind === "mismatch" ? "DISCREPANCIA" : "desempate"} ${s.file}#${s.index} mapa ${s.mapId} ` +
        `${s.from}(${cellToCode(s.from)}) ${s.canMoveAllDirections ? "8dir" : "4dir"}: ` +
        `grabado=${s.blocks} findPath=${v.mine}${v.detail ? ` (${v.detail})` : ""}`,
    );
  }
  lines.push(
    `muestras=${report.samples} ignoradas: pelea=${report.skippedFight} rechazadas=${report.skippedRejected} sinMapa=${report.skippedNoMap}`,
  );
  lines.push(
    `exact=${report.exact} sameLength=${report.sameLength} mismatches=${report.mismatches}`,
  );
  return lines;
}

export function main(
  argv: readonly string[],
  log: (l: string) => void = console.log,
): number {
  let min = 20;
  let dirArg: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string;
    if (a === "--min") min = Number(argv[++i]);
    else if (!a.startsWith("--")) dirArg = a;
    else throw new Error(`argumento desconocido: ${a}`);
  }
  if (dirArg === null) {
    throw new Error("uso: path-parity <carpeta con .jsonl> [--min 20]");
  }
  const dir = resolveDir(dirArg);
  if (dir === null) {
    log(
      `PENDIENTE-USUARIO: no existe la carpeta ${dirArg} (capturas del oráculo, sprint 01)`,
    );
    log("exact=0 sameLength=0 mismatches=0");
    return 3;
  }
  const report = buildReport(readCaptures(dir), fixtureMapLoader());
  for (const l of formatReport(report)) log(l);
  if (report.mismatches > 0) return 1;
  if (report.samples < min) {
    log(
      `BLOQUEADO parcial: ${report.samples} muestras, hacen falta ${min} (mapas 10000, 7411 y 6)`,
    );
    return 3;
  }
  return 0;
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
