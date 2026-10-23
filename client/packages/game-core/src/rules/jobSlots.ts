/**
 * Casillas del taller según el nivel del oficio (sprint 21 T5). Fuente: `job/JobConstant.java:146-150`
 * (`getTotalCaseByJobLevel`, `02-game/src`), igual en `server/game/src/job/JobConstant.kt:250-254`.
 */

export const JOB_MAX_LEVEL = 100;

/** 2 por debajo de nivel 10, `nivel / 20 + 3` (entero) hasta 99 y 9 a nivel 100. */
export function jobWorkshopSlots(level: number): number {
  if (level < 10) return 2;
  if (level >= JOB_MAX_LEVEL) return 9;
  return Math.floor(level / 20) + 3;
}
