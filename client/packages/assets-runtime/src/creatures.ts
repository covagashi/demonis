/**
 * Regla del modo Criaturas de Demonis (sprint 18, T3; VERIFICADO-CLIENTE
 * `scripts/frame_1/DoAction_34.as:600-790`). Pura. Firma congelada por T1 (`CreatureResolver` de
 * C7): el origen (`CreatureSource`) lo calcula `selectWorldModel` en `game-core`, que ya sabe qué
 * luchadores son invocaciones; aquí solo se traduce a sprite:
 *
 * - `character` de clase 1 a 12: `{ kind: "sprite", gfx: clase*10 + 2 }`;
 * - `character` de clase 21 a 27: `{ kind: "creature", gfx }` con la tabla del sprint;
 * - `monster`: `{ kind: "creature", gfx: 1748 }` si la plantilla es de jefe, si no `1747`;
 * - `none` y clases desconocidas: `null` (sin cambio).
 */

import type { CreatureSource, CreatureSprite } from "@dc/game-core";

/** Clases modernas 21 a 27 a su criatura de `assets-out/creatures/<gfx>/`. */
const MODERN_CLASS_CREATURES: Readonly<Record<number, number>> = {
  21: 1537,
  22: 1538,
  23: 1886,
  24: 3087,
  25: 3372,
  26: 3941,
  27: 7251,
};

/** Plantillas de monstruo jefe (78; `DoAction_34.as:600-790`). */
const BOSS_TEMPLATES: ReadonlySet<number> = new Set([
  58, 85, 86, 107, 113, 121, 147, 151, 173, 180, 226, 230, 232, 251, 257, 289,
  295, 373, 382, 404, 423, 430, 457, 478, 568, 605, 612, 614, 669, 670, 780,
  792, 797, 799, 800, 827, 854, 865, 866, 926, 929, 939, 940, 943, 1015, 1027,
  1045, 1051, 1071, 1072, 1085, 1086, 1087, 1159, 1170, 1184, 1185, 1186, 1187,
  1188, 1194, 1195, 4104, 4110, 4123, 4129, 4135, 4136, 4143, 4150, 4151, 4159,
  4166, 4172, 4178, 4185, 4191, 4197,
]);

export function creatureFor(source: CreatureSource): CreatureSprite | null {
  switch (source.kind) {
    case "character": {
      const { classId } = source;
      if (Number.isInteger(classId) && classId >= 1 && classId <= 12) {
        return { kind: "sprite", gfx: classId * 10 + 2 };
      }
      const gfx = MODERN_CLASS_CREATURES[classId];
      return gfx === undefined ? null : { kind: "creature", gfx };
    }
    case "monster":
      return {
        kind: "creature",
        gfx: BOSS_TEMPLATES.has(source.templateId) ? 1748 : 1747,
      };
    case "none":
      return null;
  }
}
