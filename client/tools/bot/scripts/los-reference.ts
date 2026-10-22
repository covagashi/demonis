/**
 * los-reference (sprint 17 T3): port LITERAL a TypeScript del Java del servidor 1.8.102, que genera
 * las tablas de referencia `fixtures/rules/los-10000.json` y `fixtures/rules/zones-10000.json`
 * contra las que se comprueban `rules/lineOfSight.ts` y `rules/zones.ts`.
 *
 * Es un port escrito línea a línea (no se compila el Java: `PathFinding`/`GameCase` arrastran
 * `World`, `GameMap`, `Fighter` y medio servidor, y aislar las clases costaba más que portar
 * ~250 líneas). Cada función cita el método Java original (`../Demonis/02-game/src/common/
 * PathFinding.java`) y conserva sus nombres de variable. No lo importa nadie desde `rules/`: la
 * implementación de producción se escribe aparte y se compara con estos ficheros.
 *
 * Fuentes: `checkView` :2563-2629, `checkCellView` :2639-2665, `getCaseByPos` :2632-2634,
 * `getCellListFromAreaString` :2059-2183, `drawCircleBorder` :126-213 (con `isValidCoordinate`
 * :126-137), `getDirBetweenTwoCase` :2004-2020, `getCoordByDir`/`casesByLines` :2023-2056,
 * `correctDir`, `casesByDistances`, `GetCaseIDFromDirrection` :706-729,
 * `GameCase.blockLoS`/`isEmpty` (`area/map/GameCase.java:153-160, 269-278`).
 *
 * Decisiones del port (no hay Java que lo haga por nosotros):
 * - `map.getCase(id)` devuelve `null` si el id no está en `[0, cellCount)`. Las celdas `null` que
 *   el Java mete en las listas (zonas `X` y `L` fuera del mapa) se omiten, y se quitan repetidos
 *   conservando la primera aparición.
 * - Una zona `T` sin alinear lanza `NullPointerException` en `casesByLines` (`getCoordByDir`
 *   devuelve `null`): se registra como `cells: null`.
 * - `checkCellView` sobre una celda inexistente lanza `NullPointerException` en el Java; aquí se
 *   anota la celda en el recorrido y devuelve `false`.
 *
 * Se ejecuta desde `client/` con tsx (Node 24 no resuelve los alias del workspace sin él):
 *   pnpm exec tsx tools/bot/scripts/los-reference.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  type CellData,
  decodeMapData,
  decryptMapData,
} from "@dc/game-core/rules";

const REPO_ROOT = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
);
const MAP_ID = 10000;
const HASH = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_";

// ---------------------------------------------------------------------------------------------
// Mapa (GameMap / GameCase mínimos)
// ---------------------------------------------------------------------------------------------

interface Coord {
  x: number;
  y: number;
  z: number;
}

class RefMap {
  constructor(
    readonly w: number,
    readonly h: number,
    readonly cases: CellData[],
    /** Celdas con un luchador visible (`GameCase.isEmpty() != null`). */
    readonly visibleFighters: Set<number>,
  ) {}

  getW() {
    return this.w;
  }
  getH() {
    return this.h;
  }
  /** `GameMap.getCase(int)`: `null` si no existe. */
  getCase(id: number): number | null {
    return Number.isInteger(id) && id >= 0 && id < this.cases.length
      ? id
      : null;
  }
  data(id: number): CellData {
    return this.cases[id] as CellData;
  }
  /** `GameCase.isEmpty() == null` */
  isEmptyNull(id: number): boolean {
    return !this.visibleFighters.has(id);
  }
  /** `GameCase.blockLoS()`: `loS && todos los luchadores ocultos (o ninguno)`. */
  blockLoS(id: number): boolean {
    return this.data(id).lineOfSight === 1 && this.isEmptyNull(id);
  }
}

/** `GameCase.getCaseCoordonnee` (`GameCase.java:238-250`). */
function getCaseCoordonnee(map: RefMap, cellID: number): Coord {
  const mapWidth = map.getW();
  const row = Math.floor(cellID / (mapWidth * 2 - 1));
  const column = cellID - row * (mapWidth * 2 - 1);
  const adjustedColumn = column % mapWidth;
  const y = row - adjustedColumn;
  const x = Math.trunc((cellID - (mapWidth - 1) * y) / mapWidth);
  return { x, y, z: 0 };
}

/** `PathFinding.getCaseByPos` (:2632-2634). */
function getCaseByPos(map: RefMap, x: number, y: number): number {
  const width = map.getW();
  return x * width + y * (width - 1);
}

// ---------------------------------------------------------------------------------------------
// Línea de visión: checkView / checkCellView
// ---------------------------------------------------------------------------------------------

interface Trace {
  visible: boolean;
  visited: number[];
  blockedAt: number | null;
}

/** `PathFinding.checkView` (:2563-2629). */
function checkView(
  mapHandler: RefMap,
  cellId1: number,
  cellId2: number,
): Trace {
  const visited: number[] = [];
  const startCoord = getCaseCoordonnee(mapHandler, cellId1);
  const endCoord = getCaseCoordonnee(mapHandler, cellId2);
  const startHeight = mapHandler.data(cellId1);
  const endHeight = mapHandler.data(cellId2);

  let startHeightModifier = startHeight.lineOfSight === 1 ? 1.5 : 0;
  let endHeightModifier = endHeight.lineOfSight === 1 ? 1.5 : 0;
  startHeightModifier += mapHandler.blockLoS(cellId1) ? 1.5 : 0;
  endHeightModifier += mapHandler.blockLoS(cellId2) ? 1.5 : 0;
  startCoord.z = Math.trunc(startHeight.height + startHeightModifier);
  endCoord.z = Math.trunc(endHeight.height + endHeightModifier);

  const heightDifference = endCoord.z - startCoord.z;
  const maxDistance = Math.max(
    Math.abs(startCoord.y - endCoord.y),
    Math.abs(startCoord.x - endCoord.x),
  );
  const slope = (startCoord.y - endCoord.y) / (startCoord.x - endCoord.x);
  const intercept = startCoord.y - slope * startCoord.x;
  const xDirection = endCoord.x - startCoord.x >= 0 ? 1 : -1;
  const yDirection = endCoord.y - startCoord.y >= 0 ? 1 : -1;
  let currentY = startCoord.y;
  const endX = endCoord.x * xDirection;
  let currentXWithOffset = startCoord.x + 0.5 * xDirection;

  const check = (x: number, y: number, hasSpriteOnId: boolean): boolean =>
    checkCellView(
      mapHandler,
      x,
      y,
      hasSpriteOnId,
      startCoord,
      endCoord,
      heightDifference,
      maxDistance,
      visited,
    );
  const fail = (): Trace => ({
    visible: false,
    visited,
    blockedAt: visited[visited.length - 1] ?? null,
  });

  while (currentXWithOffset * xDirection <= endX) {
    const currentYOnSlope = slope * currentXWithOffset + intercept;
    let roundUpY: number;
    let roundDownY: number;
    if (yDirection > 0) {
      roundUpY = Math.floor(currentYOnSlope + 0.5); // Math.round
      roundDownY = Math.ceil(currentYOnSlope - 0.5);
    } else {
      roundUpY = Math.ceil(currentYOnSlope - 0.5);
      roundDownY = Math.floor(currentYOnSlope + 0.5); // Math.round
    }
    let currentYToCheck = currentY;
    while (currentYToCheck * yDirection <= roundDownY * yDirection) {
      if (!check(currentXWithOffset - xDirection / 2.0, currentYToCheck, false))
        return fail();
      currentYToCheck += yDirection;
    }
    currentY = roundUpY;
    currentXWithOffset += xDirection;
  }

  let currentYToCheck = currentY;
  while (currentYToCheck * yDirection <= endCoord.y * yDirection) {
    if (!check(currentXWithOffset - 0.5 * xDirection, currentYToCheck, false))
      return fail();
    currentYToCheck += yDirection;
  }
  if (
    !check(
      currentXWithOffset - 0.5 * xDirection,
      currentYToCheck - yDirection,
      true,
    )
  )
    return fail();
  return { visible: true, visited, blockedAt: null };
}

/** `PathFinding.checkCellView` (:2639-2665). */
function checkCellView(
  mapHandler: RefMap,
  x: number,
  y: number,
  hasSpriteOnId: boolean,
  startCoord: Coord,
  endCoord: Coord,
  heightDifference: number,
  maxDistance: number,
  visited: number[],
): boolean {
  const cellNum = getCaseByPos(mapHandler, Math.trunc(x), Math.trunc(y));
  visited.push(cellNum);
  if (mapHandler.getCase(cellNum) === null) return false; // NPE en Java
  const cellData = mapHandler.data(cellNum);
  const maxCoordDifference = Math.max(
    Math.abs(startCoord.y - Math.trunc(y)),
    Math.abs(startCoord.x - Math.trunc(x)),
  );
  let coordRatio: number;
  if (maxDistance !== 0 && heightDifference !== 0) {
    coordRatio =
      (maxCoordDifference / maxDistance) * heightDifference + startCoord.z;
  } else {
    coordRatio = startCoord.z;
  }
  const cellHeight = cellData.height;
  const isBlocked = !(
    mapHandler.isEmptyNull(cellNum) ||
    maxCoordDifference === 0 ||
    hasSpriteOnId ||
    (endCoord.x === Math.trunc(x) && endCoord.y === Math.trunc(y))
  );
  if (
    cellData.lineOfSight === 1 &&
    cellData.active === 1 &&
    cellHeight <= coordRatio &&
    !isBlocked
  ) {
    return true;
  }
  if (hasSpriteOnId) return true;
  return false;
}

// ---------------------------------------------------------------------------------------------
// Zonas: getCellListFromAreaString y ayudantes
// ---------------------------------------------------------------------------------------------

/** `PathFinding.isValidCoordinate` (:126-137). */
function isValidCoordinate(map: RefMap, X: number, Y: number): boolean {
  const diff = Math.abs(map.getH() - map.getW());
  const maxrange = map.getH() + map.getW();
  if (
    X + Y >= 0 &&
    X + Math.abs(Y) <= maxrange &&
    Y <= X &&
    Y > -map.getW() &&
    Y < map.getH()
  ) {
    if (Y <= 0 && X + Math.abs(Y) > maxrange - diff * 2) return false;
    return true;
  }
  return false;
}

/** `PathFinding.drawCircleBorder` (:138-213). */
function drawCircleBorder(
  rayonduCercle: number,
  cellIDstart: number,
  map: RefMap,
): number[] {
  const out: number[] = [];
  if (rayonduCercle === 0) {
    const c = map.getCase(cellIDstart);
    if (c !== null) out.push(c);
    return out;
  }
  if (rayonduCercle < map.getH() + map.getW()) {
    const coord = getCaseCoordonnee(map, cellIDstart);
    let XcircleStart = coord.x - rayonduCercle;
    let YcircleStart = coord.y;
    const legs: [number, number][] = [
      [1, -1],
      [1, 1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [dx, dy] of legs) {
      for (let i = 0; i < rayonduCercle; i++) {
        XcircleStart += dx;
        YcircleStart += dy;
        if (isValidCoordinate(map, XcircleStart, YcircleStart)) {
          const CaseToAdd = map.getCase(
            getCaseByPos(map, XcircleStart, YcircleStart),
          );
          if (CaseToAdd !== null) out.push(CaseToAdd);
        }
      }
    }
  }
  return out;
}

/** `PathFinding.GetCaseIDFromDirrection` con `Combat = true` (:706-729). */
function getCaseIDFromDirrection(
  CaseID: number,
  Direction: string,
  map: RefMap,
): number {
  switch (Direction) {
    case "b":
      return CaseID + map.getW();
    case "d":
      return CaseID + (map.getW() - 1);
    case "f":
      return CaseID - map.getW();
    case "h":
      return CaseID - map.getW() + 1;
  }
  return -1; // a, c, e, g con Combat; y cualquier otro
}

/** `PathFinding.getDirBetweenTwoCase(cell1, cell2, map, Combat = true)` (:2004-2020). `""` = 0. */
function getDirBetweenTwoCase(
  cell1ID: number,
  cell2ID: number,
  map: RefMap,
): string {
  for (const c of ["b", "d", "f", "h"]) {
    let cell = cell1ID;
    for (let i = 0; i <= 64; i++) {
      if (getCaseIDFromDirrection(cell, c, map) === cell2ID) return c;
      cell = getCaseIDFromDirrection(cell, c, map);
    }
  }
  return "";
}

/** `PathFinding.getCoordByDir` (:2022-2032): `null` si no es una letra a..h. */
function getCoordByDir(c: string): [number, number] | null {
  const f: [number, number][] = [
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
  ];
  const i = "abcdefgh".indexOf(c);
  return c.length === 1 && i >= 0 ? (f[i] as [number, number]) : null;
}

class JavaNullPointer extends Error {}

/** `PathFinding.correctDir` aplicado a `(char)(dir ± 2)`: letras b, d, f, h ± 2 con vuelta. */
function shiftDir(dir: string, delta: number): string {
  const code = dir.charCodeAt(0) + delta;
  // 'h'-8 = '`' (96) -> 'h' ... 'a'-8 .. 'h'-8 -> a..h; 'a'+8 .. 'h'+8 -> a..h
  if (code >= 97 - 8 && code <= 104 - 8) return String.fromCharCode(code + 8);
  if (code >= 97 + 8 && code <= 104 + 8) return String.fromCharCode(code - 8);
  return String.fromCharCode(code);
}

/** `PathFinding.casesByLines` (:2034-2056). */
function casesByLines(
  center: number,
  map: RefMap,
  distance: number,
  dir: string,
): number[] {
  const allCases: number[] = [];
  const b = getCoordByDir(dir);
  if (b === null) throw new JavaNullPointer(); // dir == 0 corta antes en Java; el resto es NPE
  const c = getCaseCoordonnee(map, center);
  for (let x2 = distance; x2 >= 0; x2--) {
    const CellId = getCaseByPos(map, c.x + b[0] * x2, c.y + b[1] * x2);
    const cell = map.getCase(CellId);
    if (cell !== null && !allCases.includes(cell)) allCases.push(cell);
  }
  return allCases;
}

/** `PathFinding.casesByDistances` (:2257-2275). */
function casesByDistances(
  center: number,
  map: RefMap,
  distance: number,
): number[] {
  const allCases: number[] = [];
  const coord = getCaseCoordonnee(map, center);
  const f: [number, number][] = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (let x2 = 0; x2 <= distance; x2++) {
    const y2 = distance - x2;
    for (const b of f) {
      const CellId = getCaseByPos(
        map,
        coord.x + b[0] * x2,
        coord.y + b[1] * y2,
      );
      const cell = map.getCase(CellId);
      if (cell !== null && !allCases.includes(cell)) allCases.push(cell);
    }
  }
  return allCases;
}

/**
 * `PathFinding.getCellListFromAreaString` (:2059-2183) para las formas `P C X L T D O`.
 * Devuelve `null` si el Java lanzaría una excepción (`T` sin alinear).
 */
function getCellListFromAreaString(
  map: RefMap,
  cellIDIn: number,
  castCellID: number,
  zoneStr: string,
): number[] | null {
  let cellID = cellIDIn;
  const cases: (number | null)[] = [];
  if (map.getCase(cellID) === null) return [];
  const taille = HASH.indexOf(zoneStr.charAt(1));
  try {
    switch (zoneStr.charAt(0)) {
      case "C": {
        let i = 0;
        while (i <= taille) {
          cases.push(...drawCircleBorder(i, cellID, map));
          i += 1;
        }
        break;
      }
      case "X": {
        cases.push(map.getCase(cellID));
        for (const d of ["b", "d", "f", "h"]) {
          let cID = cellID;
          for (let a = 0; a < taille; a++) {
            cases.push(map.getCase(getCaseIDFromDirrection(cID, d, map)));
            cID = getCaseIDFromDirrection(cID, d, map);
          }
        }
        break;
      }
      case "D": {
        let pair = taille % 2 === 0 ? 0 : 1;
        while (pair < taille) {
          cases.push(...drawCircleBorder(pair, cellID, map));
          pair += 2;
        }
        break;
      }
      case "O": {
        cases.push(map.getCase(cellID));
        for (const celda of casesByDistances(cellID, map, taille)) {
          if (!cases.includes(celda)) cases.push(celda);
        }
        break;
      }
      case "T": {
        cases.push(map.getCase(cellID));
        const dir2 = getDirBetweenTwoCase(castCellID, cellID, map);
        if (dir2 === "") throw new JavaNullPointer(); // (char)(0-2) no es a..h: getCoordByDir null
        for (const caseI of casesByLines(
          cellID,
          map,
          taille,
          shiftDir(dir2, -2),
        )) {
          if (!cases.includes(caseI)) cases.push(caseI);
        }
        for (const caseI of casesByLines(
          cellID,
          map,
          taille,
          shiftDir(dir2, 2),
        )) {
          if (!cases.includes(caseI)) cases.push(caseI);
        }
        break;
      }
      case "L": {
        cases.push(map.getCase(cellID));
        const dir = getDirBetweenTwoCase(castCellID, cellID, map);
        for (let a = 0; a < taille; a++) {
          cases.push(map.getCase(getCaseIDFromDirrection(cellID, dir, map)));
          cellID = getCaseIDFromDirrection(cellID, dir, map);
        }
        break;
      }
      case "P":
        cases.push(map.getCase(cellID));
        break;
      default:
        throw new Error(`forma no cubierta por la referencia: ${zoneStr}`);
    }
  } catch (e) {
    if (e instanceof JavaNullPointer) return null;
    throw e;
  }
  const out: number[] = [];
  for (const c of cases) if (c !== null && !out.includes(c)) out.push(c);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Generación de las tablas
// ---------------------------------------------------------------------------------------------

function loadMap10000(): RefMap {
  const fx = JSON.parse(
    readFileSync(join(REPO_ROOT, "fixtures", "maps", `${MAP_ID}.json`), "utf8"),
  ) as { width: number; height: number; keyHex: string; mapDataHex: string };
  const cells = decodeMapData(decryptMapData(fx.mapDataHex, fx.keyHex));
  return new RefMap(fx.width, fx.height, cells, new Set());
}

/** Distancia Manhattan en coordenadas lógicas (`PathFinding.getDistanceBetween`). */
function manhattan(map: RefMap, a: number, b: number): number {
  if (a === b) return 0;
  const ca = getCaseCoordonnee(map, a);
  const cb = getCaseCoordonnee(map, b);
  return Math.abs(ca.x - cb.x) + Math.abs(ca.y - cb.y);
}

function buildLos(map: RefMap): string {
  const lines: string[] = [];
  for (const from of [270, 312, 100]) {
    for (let to = 0; to < map.cases.length; to++) {
      if (!map.data(to).serverWalkable || manhattan(map, from, to) > 10)
        continue;
      for (const occupiedTarget of [false, true]) {
        const visible = new Set([from]);
        if (occupiedTarget) visible.add(to);
        const m = new RefMap(map.w, map.h, map.cases, visible);
        const t = checkView(m, from, to);
        lines.push(
          `${JSON.stringify({ from, to, occupiedTarget, visible: t.visible, blockedAt: t.blockedAt, visited: t.visited })}`,
        );
      }
    }
  }
  return `{\n"map": ${MAP_ID},\n"generator": "tools/bot/scripts/los-reference.ts",\n"cases": [\n${lines.join(",\n")}\n]\n}\n`;
}

function buildZones(map: RefMap): string {
  const lines: string[] = [];
  const w = map.getW();
  const stepOf: Record<string, number> = { b: w, d: w - 1, f: -w, h: -(w - 1) };
  for (const center of [0, 1, 14, 15, 250, 478]) {
    const origins = new Set<number>([
      center,
      center + 1,
      232,
      0,
      100,
      300,
      477,
    ]);
    for (const step of Object.values(stepOf)) {
      for (let k = 1; k <= 3; k++) origins.add(center - step * k);
    }
    const sortedOrigins = [...origins]
      .filter((o) => o >= 0 && o < map.cases.length)
      .sort((a, b) => a - b);
    for (const shape of "PCXLTDO") {
      for (let size = 0; size <= 4; size++) {
        for (const origin of sortedOrigins) {
          const zone = `${shape}${HASH[size]}`;
          const cells = getCellListFromAreaString(map, center, origin, zone);
          lines.push(`${JSON.stringify({ zone, center, origin, cells })}`);
        }
      }
    }
  }
  return `{\n"map": ${MAP_ID},\n"generator": "tools/bot/scripts/los-reference.ts",\n"cases": [\n${lines.join(",\n")}\n]\n}\n`;
}

function main(): void {
  const map = loadMap10000();
  const dir = join(REPO_ROOT, "fixtures", "rules");
  writeFileSync(join(dir, "los-10000.json"), buildLos(map));
  writeFileSync(join(dir, "zones-10000.json"), buildZones(map));
  process.stdout.write(
    "fixtures/rules/los-10000.json y zones-10000.json generados\n",
  );
}

main();
