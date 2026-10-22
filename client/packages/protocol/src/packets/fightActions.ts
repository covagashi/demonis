import type { GmEntry } from "./actor";

/**
 * Acciones `GA` de pelea (sprint 17, T1: solo tipos; `parseFightAction` lo implementa T2 en este
 * mismo fichero). Contrato completo en `docs/fight.md`; formatos en
 * `sprints/sprint-17-combate-nucleo.md`, tabla «Acciones `GA` en pelea». Fuentes relativas a
 * `02-game/src/`; lectura del cliente en `dofus/aks/GameActions.as:321-760` y
 * `extend/GameActionsEx.as:134-619`.
 *
 * `parseFightAction(type: number, params: string): FightAction` es pura y **nunca lanza**: unos
 * `params` que no cuadran con el tipo dan `{ t: "unknown", type, params, error }`. El actor del
 * `GA` no va dentro de la acción (lo lleva `move.action.actorId` y `FightEvent.actorId`).
 *
 * Reglas de lectura comunes (T2):
 * - Los valores se parten por `,` y se recortan con `trim()` (el glifo 307 manda `", 0, 1, 1,"`,
 *   `fight/traps/Glyph.java:73-75`).
 * - Deltas con signo: `"+8"` = 8, `"-12"` = -12, `"-0"` = 0 (el cierre de lanzamiento
 *   `GA;102;<id>;<id>,-0` se reconoce por `type 102` y `delta 0`, ver `docs/fight.md`).
 * - Datos planos: sin `Map`, `Set` ni `undefined` (reglas de `registry.ts`).
 */

/** PV: `<objetivo>,<delta>[,<elemento>]` (`fight/spells/Effect.java:1051,1711,1723`). */
export type FightLpActionType = 100 | 108 | 110;
/** PA: `<objetivo>,<delta>`; 102 = PA gastados (`fight/Fight.java:3324,3349`). */
export type FightApActionType = 101 | 102 | 111 | 120 | 168;
/** PM: `<objetivo>,<delta>`; 129 = PM gastados (`Fight.java:3797,5195`). */
export type FightMpActionType = 127 | 128 | 129 | 78 | 169;
/** Alta de luchador con una entrada `GM` sin `GM|` en `params` (`Effect.java:2020,2192`). */
export type FightSummonActionType = 180 | 181 | 780 | 147 | 185 | 2144;
/** Efecto visual suelto `<celda>,<gfx>,<tipoVisual>,<anim>,<nivel>` (`Fight.java:3384-3394`). */
export type FightVisualActionType = 208 | 228;
/** Solo mensaje de registro (`GameActions.as:505-605,679-733`). */
export type FightMessageActionType =
  | 105
  | 164
  | 106
  | 107
  | 130
  | 132
  | 140
  | 151
  | 166
  | 149
  | 165
  | 2011;
/** Duelo (`common/SocketManager.java:445-475`). */
export type FightDuelActionType = 900 | 901 | 902 | 903;

/**
 * Tipos del grupo de buffs `<objetivo>,<valor>,<turnos>` (`GameActions.as:606-678`), en el
 * orden de la tabla del sprint. Los rangos `114-119`, `122-126`, `152-157`, `160-163`,
 * `210-219`, `240-249`, `606-611`, `2008-2010` y `2112-2114` van desplegados.
 */
export const FIGHT_BUFF_ACTION_TYPES: readonly number[] = Object.freeze([
  112, 114, 115, 116, 117, 118, 119, 122, 123, 124, 125, 126, 138, 142, 145,
  152, 153, 154, 155, 156, 157, 160, 161, 162, 163, 178, 179, 182, 186, 210,
  211, 212, 213, 214, 215, 216, 217, 218, 219, 225, 226, 240, 241, 242, 243,
  244, 245, 246, 247, 248, 249, 606, 607, 608, 609, 610, 611, 2008, 2009, 2010,
  2112, 2113, 2114,
]);

/**
 * Animación del lanzador en el 300 (`Fight.java:3355-3375`): número `n` → `"anim" + n`; `-1` →
 * ninguna; `-2` → ninguna con efecto; lista `a~b` → un nombre por elemento (cada elemento entero
 * `n` pasa a `"anim" + n`, el resto se deja tal cual).
 */
export type FightSpellAnim =
  | { kind: "none" }
  | { kind: "noneWithEffect" }
  | { kind: "names"; names: readonly string[] };

/** Unión de las acciones `GA` en pelea, discriminada por `t`. */
export type FightAction =
  /** 1: `a<origen><bloques>` sin decodificar (camino de `decodePath`, sprint 11). */
  | { t: "move"; path: string }
  | {
      t: "lp";
      type: FightLpActionType;
      targetId: number;
      delta: number;
      element: number | null;
    }
  | { t: "ap"; type: FightApActionType; targetId: number; delta: number }
  | { t: "mp"; type: FightMpActionType; targetId: number; delta: number }
  /** 103: `<idMuerto>` (`SocketManager.java:1180-1188`). */
  | { t: "die"; targetId: number }
  /** 104: `params` vacío; placaje fallido del actor (`Fight.java:3689-3697`). */
  | { t: "tackle" }
  /** 4: `<objetivo>,<celda>` (`Effect.java:1231-1234`). */
  | { t: "teleport"; targetId: number; cell: number }
  /** 5: `<objetivo>,<celda>`, empuje o deslizamiento (`Effect.java:1092,1137`). */
  | { t: "slide"; targetId: number; cell: number }
  /** 11: `<objetivo>,<dirección>` (`GameActions.as:323-328`). */
  | { t: "direction"; targetId: number; dir: number }
  /** 50: `<idLlevado>`; el actor es el porteador (`Effect.java:1277`). */
  | { t: "carry"; carriedId: number }
  /** 51: `<celda>`; el actor lanza a quien lleva (`Effect.java:1303`). */
  | { t: "throw"; cell: number }
  /** 52: `<idLlevado>,<celda>` (`GameActions.as:346-357`). */
  | { t: "uncarry"; carriedId: number; cell: number }
  /** 950: `<objetivo>,<estado>,<0|1>` (`Effect.java:910`; `SocketManager.java:78-90`). */
  | { t: "state"; targetId: number; stateId: number; on: boolean }
  /** 150: `<objetivo>,<turnos>[,1]`; `turns > 0` = invisible (`Fighter.java:1344`). */
  | { t: "invisible"; targetId: number; turns: number }
  /**
   * Alta de luchador: `params` es una entrada `GM` en formato pelea (`+<celda>;<dir>;...`),
   * leída con el parser de entrada del sprint 13 y `fighting = true`.
   */
  | { t: "summon"; type: FightSummonActionType; entry: GmEntry }
  /**
   * 300: `<hechizo>,<celda>,<gfx>,<nivel>,<tipoVisual>,<anim>,<delante 0|1>`
   * (`Fight.java:3306,3355-3375`).
   */
  | {
      t: "spell";
      spellId: number;
      cell: number;
      gfx: number;
      level: number;
      visualType: number;
      anim: FightSpellAnim;
      front: boolean;
    }
  /**
   * 301: crítico. `params` = `"0"` en el crítico de arma (`weapon: true`); si no, el visual del
   * 300 sin leer (`Fight.java:3158,3290`).
   */
  | { t: "critical"; weapon: boolean; raw: string }
  /** 302: `<hechizo>` (`Fight.java:3310`). */
  | { t: "criticalFail"; spellId: number }
  /** 303: `<celda>` (`Fight.java:3155-3170`). */
  | { t: "weapon"; cell: number }
  /** 305: `params` vacío (`Fight.java:3155-3170`). */
  | { t: "weaponFail" }
  /**
   * 306: `<hechizo>,<celda>,<gfx>,<nivel>,1,<lanzador>`; el actor es el que la pisa
   * (`fight/traps/Trap.java:104-109`).
   */
  | {
      t: "trap";
      spellId: number;
      cell: number;
      gfx: number;
      level: number;
      casterId: number;
    }
  /**
   * 307: `<hechizo>,<celda>, 0, 1, 1,<lanzador>` (con espacios); `gfx` y `level` son los campos 3 y
   * 4 tras `trim()` (`fight/traps/Glyph.java:72-75`).
   */
  | {
      t: "glyph";
      spellId: number;
      cell: number;
      gfx: number;
      level: number;
      casterId: number;
    }
  /** 308: `<objetivo>,<valor>` (`Effect.java:1345`). */
  | { t: "dodgeAp"; targetId: number; value: number }
  /** 309: `<objetivo>,<valor>` (`Effect.java:1465`). */
  | { t: "dodgeMp"; targetId: number; value: number }
  /** Grupo de buffs (`FIGHT_BUFF_ACTION_TYPES`): `<objetivo>,<valor>,<turnos>`. */
  | {
      t: "buff";
      type: number;
      targetId: number;
      value: number;
      turns: number;
    }
  /** 200: `<celda>,<frame>`, como `GDF` (`GameActions.as:734-739`). */
  | { t: "objectFrame"; cell: number; frame: number }
  | {
      t: "visual";
      type: FightVisualActionType;
      cell: number;
      gfx: number;
      visualType: number;
      anim: string;
      level: number;
    }
  /**
   * 999: `params` es una línea de servidor completa (`GDZ...`, `GDC...`) que se procesa como si
   * llegara sola (`Trap.java:80-100`; `GameActions.as:757-758`).
   */
  | { t: "command"; line: string }
  /**
   * Solo registro: `targetId` = primer valor si es entero (si no, `null`); `values` = el resto, sin
   * interpretar.
   */
  | {
      t: "message";
      type: FightMessageActionType;
      targetId: number | null;
      values: readonly string[];
    }
  /**
   * Duelo. 900 (reto), 901 (aceptado) y 902 (anulado): `params` = `<otroId>`, el actor es el
   * retador (900) o quien acepta o anula. 903: `params` = `<o|z>` (error), `otherId: null`.
   */
  | {
      t: "duel";
      type: FightDuelActionType;
      otherId: number | null;
      error: string | null;
    }
  /** 0: `GA;0`, rechazo de la acción propia (sprint 14). */
  | { t: "reject" }
  /** Tipo fuera de la tabla o `params` que no cuadran: `error` = motivo, `null` si es tipo desconocido. */
  | { t: "unknown"; type: number; params: string; error: string | null };

/** Valores de `FightAction["t"]`. */
export type FightActionTag = FightAction["t"];
