/**
 * print-formations [--write]  (sprint 20, T7)
 *
 * Dibuja en ASCII las cinco formaciones de seguimiento llamando a `formationTarget` (la función
 * real de `@dc/game-core`) sobre un mapa vacío de 15x17 con el ancla en el centro lógico `(15,0)`:
 * asigna los seguidores uno detrás de otro, cada uno reservando su celda, como hará T8. El dibujo
 * va en posición de pantalla (rombos al tresbolillo): `M` es el maestro, `1..9` y `a..z` el orden
 * de asignación y `.` las celdas libres.
 *
 * Sin argumentos imprime el bloque; con `--write` lo pega en `docs/heroes-formations.md` entre las
 * marcas `<!-- formations:begin -->` y `<!-- formations:end -->`. Se ejecuta con tsx:
 * `pnpm exec tsx tools/bot/scripts/print-formations.ts --write`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { type FollowFormation, formationTarget } from "@dc/game-core";
import {
  type CellData,
  cellToXY,
  decodeCell,
  type PathMap,
} from "@dc/game-core/rules";

const W = 15;
const H = 17;
const ANCHOR = 225;
const LABELS = "123456789abcdefghijklmnopqrstuvwxyz";

/** Seguidores que se dibujan: la lista entera de cada formación (`docs/heroes-formations.md` §2). */
const ROWS: readonly {
  formation: FollowFormation;
  count: number;
  note: string;
}[] = [
  { formation: "compact", count: 12, note: "12 huecos" },
  { formation: "circle", count: 20, note: "20 huecos" },
  { formation: "spread", count: 16, note: "16 huecos" },
  {
    formation: "line",
    count: 8,
    note: "8 huecos, sin último paso (detrás = (-1,0))",
  },
  { formation: "cross", count: 12, note: "12 huecos" },
];

function emptyMap(): PathMap {
  const base = decodeCell("HhGaeaaaaa");
  const count = W * H + (W - 1) * (H - 1);
  const cells: CellData[] = [];
  for (let i = 0; i < count; i++) cells.push({ ...base });
  return { width: W, cellCount: count, cells };
}

function assign(
  map: PathMap,
  formation: FollowFormation,
  count: number,
): number[] {
  const reserved = new Set<number>();
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const cell = formationTarget({
      map,
      anchor: ANCHOR,
      formation,
      lastStepDir: null,
      start: 0,
      reserved,
      occupied: new Set(),
      exit: false,
      canMoveAllDirections: true,
    });
    if (cell === null) break;
    out.push(cell);
    reserved.add(cell);
  }
  return out;
}

/** Posición de pantalla de un desplazamiento lógico: `x+1` abajo a la derecha, `y+1` abajo a la izquierda. */
function screen(cell: number): { col: number; row: number } {
  const p = cellToXY(cell, W);
  const o = cellToXY(ANCHOR, W);
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  return { col: dx - dy, row: dx + dy };
}

function draw(cells: readonly number[]): string[] {
  const marks = new Map<string, string>([["0,0", "M"]]);
  // Recuadro de las marcas con una celda de margen.
  let [c0, c1, r0, r1] = [-1, 1, -1, 1];
  cells.forEach((cell, i) => {
    const { col, row } = screen(cell);
    marks.set(`${col},${row}`, LABELS[i] ?? "?");
    c0 = Math.min(c0, col - 1);
    c1 = Math.max(c1, col + 1);
    r0 = Math.min(r0, row - 1);
    r1 = Math.max(r1, row + 1);
  });
  const lines: string[] = [];
  for (let row = r0; row <= r1; row++) {
    let line = "";
    for (let col = c0; col <= c1; col++) {
      // Solo hay celda donde `col` y `row` tienen la misma paridad.
      const here = (col + row) % 2 === 0;
      line += here ? (marks.get(`${col},${row}`) ?? ".") : " ";
      line += " ";
    }
    lines.push(line.trimEnd());
  }
  return lines;
}

function render(): string {
  const map = emptyMap();
  const parts: string[] = [];
  for (const r of ROWS) {
    const cells = assign(map, r.formation, r.count);
    parts.push(`\`${r.formation}\` (${r.note}; celdas ${cells.join(", ")}):`);
    parts.push("");
    parts.push("```text");
    parts.push(...draw(cells));
    parts.push("```");
    parts.push("");
  }
  return parts.join("\n").trimEnd();
}

const BEGIN = "<!-- formations:begin -->";
const END = "<!-- formations:end -->";

const block = render();
if (process.argv.includes("--write")) {
  const here = dirname(fileURLToPath(import.meta.url));
  const doc = resolve(here, "../../../docs/heroes-formations.md");
  const text = readFileSync(doc, "utf8");
  const a = text.indexOf(BEGIN);
  const b = text.indexOf(END);
  if (a === -1 || b === -1 || b < a)
    throw new Error(`faltan las marcas ${BEGIN} y ${END} en ${doc}`);
  const next = `${text.slice(0, a + BEGIN.length)}\n\n${block}\n\n${text.slice(b)}`;
  writeFileSync(doc, next);
  console.log(`escrito ${doc}`);
} else {
  console.log(block);
}
