import { DEFAULT_PARSE_CONTEXT } from "../context";
import { fail, flag, int } from "../fields";
import { type GmEntry, parseActorWire } from "./actor";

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

// ---------------------------------------------------------------------------------------------
// parseFightAction (sprint 17, T2). Fuentes relativas a `02-game/src/`; líneas verificadas contra
// 1.8.102 (las del sprint estaban desplazadas).
// ---------------------------------------------------------------------------------------------

const LP_TYPES: readonly number[] = [100, 108, 110];
const AP_TYPES: readonly number[] = [101, 102, 111, 120, 168];
const MP_TYPES: readonly number[] = [127, 128, 129, 78, 169];
const SUMMON_TYPES: readonly number[] = [180, 181, 780, 147, 185, 2144];
const VISUAL_TYPES: readonly number[] = [208, 228];
const MESSAGE_TYPES: readonly number[] = [
  105, 164, 106, 107, 130, 132, 140, 151, 166, 149, 165, 2011,
];
const DUEL_TYPES: readonly number[] = [900, 901, 902, 903];
const BUFF_TYPES: ReadonlySet<number> = new Set(FIGHT_BUFF_ACTION_TYPES);

/** Entero con signo opcional (`"+8"` = 8, `"-0"` = 0). */
function signed(text: string | undefined, what: string): number {
  const t = text?.trim();
  const n = int(t?.startsWith("+") ? t.slice(1) : t, what);
  return n === 0 ? 0 : n;
}

/** Valores de `params` partidos por `,` y recortados. */
function values(params: string, min: number, what: string): string[] {
  const parts = params.split(",").map((part) => part.trim());
  if (parts.length < min) {
    fail(
      `${what}: se esperaban al menos ${min} valores, llegaron ${parts.length}`,
    );
  }
  return parts;
}

// fight/Fight.java:3363-3382 (`buildSpellVisualPacket`)
function parseSpellAnim(text: string): FightSpellAnim {
  if (text === "-1") return { kind: "none" };
  if (text === "-2") return { kind: "noneWithEffect" };
  return {
    kind: "names",
    names: text.split("~").map((n) => (/^-?\d+$/.test(n) ? `anim${n}` : n)),
  };
}

function parseFightActionOrThrow(type: number, params: string): FightAction {
  if (LP_TYPES.includes(type)) {
    // fight/spells/Effect.java:1051,1711,1723; common/SocketManager.java:1017-1035
    const v = values(params, 2, `GA${type}`);
    return {
      t: "lp",
      type: type as FightLpActionType,
      targetId: int(v[0], `GA${type}.target`),
      delta: signed(v[1], `GA${type}.delta`),
      element:
        v[2] === undefined || v[2] === ""
          ? null
          : int(v[2], `GA${type}.element`),
    };
  }
  if (AP_TYPES.includes(type)) {
    // fight/Fight.java:3324,3349 (el cierre `GA;102;<id>;<id>,-0` es 102 con delta 0)
    const v = values(params, 2, `GA${type}`);
    return {
      t: "ap",
      type: type as FightApActionType,
      targetId: int(v[0], `GA${type}.target`),
      delta: signed(v[1], `GA${type}.delta`),
    };
  }
  if (MP_TYPES.includes(type)) {
    // fight/Fight.java:3797,5195
    const v = values(params, 2, `GA${type}`);
    return {
      t: "mp",
      type: type as FightMpActionType,
      targetId: int(v[0], `GA${type}.target`),
      delta: signed(v[1], `GA${type}.delta`),
    };
  }
  if (SUMMON_TYPES.includes(type)) {
    // fight/spells/Effect.java:2020,2192: entrada `GM` sin `GM|`
    if (!params.startsWith("+")) {
      fail(`GA${type}: la entrada GM no empieza por +`);
    }
    const entry: GmEntry = {
      op: "add",
      actor: parseActorWire(params.slice(1), {
        ...DEFAULT_PARSE_CONTEXT,
        fighting: true,
      }),
    };
    return { t: "summon", type: type as FightSummonActionType, entry };
  }
  if (VISUAL_TYPES.includes(type)) {
    // fight/Fight.java:3384-3402 (`sendSpellVisualEffect`)
    const v = values(params, 5, `GA${type}`);
    return {
      t: "visual",
      type: type as FightVisualActionType,
      cell: int(v[0], `GA${type}.cell`),
      gfx: int(v[1], `GA${type}.gfx`),
      visualType: int(v[2], `GA${type}.visualType`),
      anim: v[3] ?? "",
      level: int(v[4], `GA${type}.level`),
    };
  }
  if (MESSAGE_TYPES.includes(type)) {
    // dofus/aks/GameActions.as:505-605,679-733: solo registro
    const v = params === "" ? [] : params.split(",").map((part) => part.trim());
    const first = v[0];
    return {
      t: "message",
      type: type as FightMessageActionType,
      targetId:
        first !== undefined && /^-?\d+$/.test(first)
          ? int(first, `GA${type}.target`)
          : null,
      values: v.slice(1),
    };
  }
  if (DUEL_TYPES.includes(type)) {
    // common/SocketManager.java:445-475
    const dtype = type as FightDuelActionType;
    if (type === 903) {
      return { t: "duel", type: dtype, otherId: null, error: params };
    }
    return {
      t: "duel",
      type: dtype,
      otherId: int(params, `GA${type}.otherId`),
      error: null,
    };
  }
  if (BUFF_TYPES.has(type)) {
    // dofus/aks/GameActions.as:606-678. Si falta `<turnos>` se toma 0 (sin duración).
    const v = values(params, 2, `GA${type}`);
    return {
      t: "buff",
      type,
      targetId: int(v[0], `GA${type}.target`),
      value: signed(v[1], `GA${type}.value`),
      turns:
        v[2] === undefined || v[2] === "" ? 0 : signed(v[2], `GA${type}.turns`),
    };
  }
  switch (type) {
    case 0:
      // common/SocketManager.java:1052-1075 (`GA;0`)
      return { t: "reject" };
    case 1:
      // fight/Fight.java:3673-3722 (`onFighterDeplace`)
      if (params === "") fail("GA1: camino vacio");
      return { t: "move", path: params };
    case 103:
      // common/SocketManager.java:1180-1188
      return { t: "die", targetId: int(params, "GA103.target") };
    case 104:
      // fight/Fight.java:3689-3697 (placaje fallido)
      return { t: "tackle" };
    case 4: {
      // fight/spells/Effect.java:1231-1234
      const v = values(params, 2, "GA4");
      return {
        t: "teleport",
        targetId: int(v[0], "GA4.target"),
        cell: int(v[1], "GA4.cell"),
      };
    }
    case 5: {
      // fight/spells/Effect.java:1092,1137
      const v = values(params, 2, "GA5");
      return {
        t: "slide",
        targetId: int(v[0], "GA5.target"),
        cell: int(v[1], "GA5.cell"),
      };
    }
    case 11: {
      // dofus/aks/GameActions.as:323-328
      const v = values(params, 2, "GA11");
      return {
        t: "direction",
        targetId: int(v[0], "GA11.target"),
        dir: int(v[1], "GA11.dir"),
      };
    }
    case 50:
      // fight/spells/Effect.java:1277
      return { t: "carry", carriedId: int(params.trim(), "GA50.carried") };
    case 51:
      // fight/spells/Effect.java:1303
      return { t: "throw", cell: int(params.trim(), "GA51.cell") };
    case 52: {
      // dofus/aks/GameActions.as:346-357
      const v = values(params, 2, "GA52");
      return {
        t: "uncarry",
        carriedId: int(v[0], "GA52.carried"),
        cell: int(v[1], "GA52.cell"),
      };
    }
    case 950: {
      // fight/spells/Effect.java:910; common/SocketManager.java:78-90
      const v = values(params, 3, "GA950");
      return {
        t: "state",
        targetId: int(v[0], "GA950.target"),
        stateId: int(v[1], "GA950.state"),
        on: flag(v[2], "GA950.on"),
      };
    }
    case 150: {
      // fight/Fighter.java:1344; dofus/aks/GameActions.as:693-726
      const v = values(params, 2, "GA150");
      return {
        t: "invisible",
        targetId: int(v[0], "GA150.target"),
        turns: int(v[1], "GA150.turns"),
      };
    }
    case 300: {
      // fight/Fight.java:3314,3363-3382
      const v = values(params, 7, "GA300");
      return {
        t: "spell",
        spellId: int(v[0], "GA300.spell"),
        cell: int(v[1], "GA300.cell"),
        gfx: int(v[2], "GA300.gfx"),
        level: int(v[3], "GA300.level"),
        visualType: int(v[4], "GA300.visualType"),
        anim: parseSpellAnim(v[5] ?? ""),
        front: flag(v[6], "GA300.front"),
      };
    }
    case 301:
      // fight/Fight.java:3166 (arma, `"0"`), :3318 (hechizo, mismo visual del 300)
      return { t: "critical", weapon: params === "0", raw: params };
    case 302:
      // fight/Fight.java:3298
      return { t: "criticalFail", spellId: int(params.trim(), "GA302.spell") };
    case 303:
      // fight/Fight.java:3163
      return { t: "weapon", cell: int(params.trim(), "GA303.cell") };
    case 305:
      // fight/Fight.java:3090,3111,3153
      return { t: "weaponFail" };
    case 306:
    case 307: {
      // fight/traps/Trap.java:104-109 (306); fight/traps/Glyph.java:70-75 (307, con espacios)
      const v = values(params, 6, `GA${type}`);
      return {
        t: type === 306 ? "trap" : "glyph",
        spellId: int(v[0], `GA${type}.spell`),
        cell: int(v[1], `GA${type}.cell`),
        gfx: int(v[2], `GA${type}.gfx`),
        level: int(v[3], `GA${type}.level`),
        casterId: int(v[5], `GA${type}.caster`),
      };
    }
    case 308:
    case 309: {
      // fight/spells/Effect.java (esquiva de PA y de PM)
      const v = values(params, 2, `GA${type}`);
      return {
        t: type === 308 ? "dodgeAp" : "dodgeMp",
        targetId: int(v[0], `GA${type}.target`),
        value: signed(v[1], `GA${type}.value`),
      };
    }
    case 200: {
      // dofus/aks/GameActions.as:734-739
      const v = values(params, 2, "GA200");
      return {
        t: "objectFrame",
        cell: int(v[0], "GA200.cell"),
        frame: int(v[1], "GA200.frame"),
      };
    }
    case 999:
      // fight/traps/Trap.java:86-101; fight/traps/Glyph.java:84-110; GameActions.as:757-758
      if (params === "") fail("GA999: linea vacia");
      return { t: "command", line: params };
    default:
      return { t: "unknown", type, params, error: null };
  }
}

/**
 * Lee los `params` de un `GA` de pelea (`move.action.params`) según su `type`. Pura y nunca
 * lanza: si los `params` no cuadran, da `{ t: "unknown", type, params, error }`.
 */
export function parseFightAction(type: number, params: string): FightAction {
  try {
    return parseFightActionOrThrow(type, params);
  } catch (error) {
    return {
      t: "unknown",
      type,
      params,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
