/**
 * Actores sintéticos para las medidas de rendimiento (sprint 13, T6): sin dependencias, lo usan el
 * arnés y el spec de rendimiento del mundo (retirado con Electron).
 */

/** Clases jugables: gfx `clase * 10 + sexo` (`10` a `121`). */
const CLASS_GFX = [10, 11, 20, 21, 30, 31, 40, 41, 50, 51, 60, 61];
/** Monstruos de Astrub con sprite en piezas (Bouftou, Tofu, Piou...). */
const MONSTER_GFX = [1108, 1001, 1003, 1058];
const HATS = ["2bb", "2b8", "2b9", "2ba"];
const CAPES = ["2a5", "2e8", "2f2", "2f6"];

function hex(n: number): string {
  return (n & 0xffffff).toString(16);
}

/**
 * `count` actores sintéticos (SINTÉTICO: formatos del sprint 13) en celdas caminables: jugadores
 * con colores y accesorios y grupos de monstruos, todos en su `static` animado.
 */
export function syntheticLines(
  cells: readonly number[],
  count: number,
): string[] {
  const entries: string[] = [];
  for (let i = 0; i < count && i < cells.length; i++) {
    const cell = cells[i] ?? 0;
    const dir = [1, 3, 5, 7, 0, 2, 4, 6][i % 8] ?? 1;
    if (i % 4 === 3) {
      const gfx = MONSTER_GFX[i % MONSTER_GFX.length] ?? 1108;
      entries.push(
        `+${cell};${dir};0;${-100 - i};171;-3;${gfx}^100;5;ffebcd,-1,ffebcd;0,0,0,0`,
      );
      continue;
    }
    const gfx = CLASS_GFX[i % CLASS_GFX.length] ?? 10;
    const c1 = hex(0x204080 + i * 0x0a1f37);
    const c2 = hex(0xc08040 + i * 0x13070b);
    const c3 = hex(0x405020 + i * 0x0b2f11);
    const acc = `2a,${HATS[i % HATS.length]},${CAPES[i % CAPES.length]},,`;
    entries.push(
      `+${cell};${dir};0;${1000 + i};Heroe${i};${Math.floor(gfx / 10)};${gfx}^100;${gfx % 10};0,0,0,${1050 + i};${c1};${c2};${c3};${acc};0;;;;;0;;0`,
    );
  }
  return [`GM|${entries.join("|")}`];
}
