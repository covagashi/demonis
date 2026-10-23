/**
 * XP base de cada habilidad de recolección (sprint 21 T8, revisión final). No viaja en `JS`: es el
 * último argumento de cada `new JobAction(<skill>, min, max, false, tiempo, <xp>)` de
 * `job/JobConstant.java:243-615` (`getPosActionsToJob`, `02-game/src`), igual en
 * `server/game/src/job/JobConstant.kt`. El servidor la multiplica por `rate.job`
 * (`job/JobAction.java:254-256`), que aquí es `JOB_XP_RATE`.
 */

import { JOB_XP_RATE } from "./jobCraft";

const HARVEST_BASE_XP: Readonly<Record<number, number>> = {
  6: 10,
  10: 25,
  24: 10,
  25: 15,
  26: 20,
  28: 25,
  29: 40,
  30: 55,
  31: 50,
  33: 40,
  34: 50,
  35: 70,
  37: 35,
  38: 65,
  39: 15,
  40: 20,
  41: 45,
  45: 10,
  46: 25,
  50: 30,
  52: 35,
  53: 15,
  54: 45,
  55: 35,
  56: 30,
  57: 20,
  58: 40,
  68: 10,
  69: 15,
  71: 20,
  72: 25,
  73: 30,
  74: 35,
  124: 10,
  125: 15,
  126: 25,
  127: 35,
  128: 10,
  129: 20,
  130: 30,
  131: 35,
  136: 5,
  139: 30,
  140: 50,
  141: 30,
  154: 40,
  155: 65,
  158: 75,
  159: 35,
  160: 35,
  161: 60,
  162: 35,
  174: 55,
  200: 60,
  201: 60,
  202: 60,
  203: 80,
  204: 80,
};

/** XP por recolectar con la habilidad `skillId` (con el rate de Pippop), o `null` si no es de recolección. */
export function harvestXp(skillId: number): number | null {
  const base = HARVEST_BASE_XP[skillId];
  return base === undefined ? null : base * JOB_XP_RATE;
}
