/**
 * Reglas de fabricación de oficios (sprint 21 T8). Fuentes: `common/Formulas.java`
 * (`calculXpWinCraft`, `02-game/src`), igual en `server/game/src/common/Formulas.kt:528-577`, y
 * `job/JobConstant.java:146-150` para las casillas.
 */

import { JOB_MAX_LEVEL, jobWorkshopSlots } from "./jobSlots";

/**
 * `rate.job` de Pippop. El servidor no lo envía: la maqueta aprobada del panel Oficios lo fija en 3
 * («XP x3 en Pippop»); si cambia la configuración del servidor, cambia aquí.
 */
export const JOB_XP_RATE = 3;

/** XP base por fabricar con `cases` casillas a nivel `level` (`Formulas.calculXpWinCraft`). */
export function craftXp(level: number, cases: number): number {
  if (level >= JOB_MAX_LEVEL) return 0;
  switch (cases) {
    case 1:
      return level < 40 ? 1 : 0;
    case 2:
      return level < 60 ? 10 : 0;
    case 3:
      return level > 9 && level < 80 ? 25 : 0;
    case 4:
      return level > 19 ? 50 : 0;
    case 5:
      return level > 39 ? 100 : 0;
    case 6:
      return level > 59 ? 250 : 0;
    case 7:
      return level > 79 ? 500 : 0;
    case 8:
      return level > 99 ? 1000 : 0;
    default:
      return 0;
  }
}

/** Nivel de oficio mínimo para tener `cases` casillas (inversa de `jobWorkshopSlots`). */
export function jobLevelForSlots(cases: number): number {
  if (cases <= 2) return 1;
  for (let level = 1; level <= JOB_MAX_LEVEL; level++) {
    if (jobWorkshopSlots(level) >= cases) return level;
  }
  return JOB_MAX_LEVEL;
}
