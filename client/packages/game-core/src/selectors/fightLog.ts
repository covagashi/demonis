/**
 * Mensajes de pelea en el chat (sprint 18, T2; `addFightEventMessage` del Flash). Firma congelada
 * por T1 (`docs/fight-ui.md` §7 y §10).
 *
 * Cada mensaje usa la clave del lang `lang` (`LOST_LP`, `WIN_LP`, `DIE`...) con `%1`, `%2` por los
 * parámetros. El lang del cliente no se pudo consultar al escribir esto (`assets-out/` no está
 * versionado), así que cada clave lleva una plantilla en español de respaldo en `TEMPLATES`: si
 * el lang trae la clave manda el lang; si no, la plantilla.
 */

import type { ChatLine, ChatPart } from "../chat/types";
import type { LangData } from "../lang/types";
import type { FightAction, FightEvent, FightMarker } from "../state/fight";
import type { SessionState } from "../state/types";
import { actorLangOf, fighterName, spellName, stateName } from "./fightNames";

/** Línea de pelea sin `id`: el registro de la app (T5) le da uno al guardarla. */
export type FightLogLine = Omit<ChatLine, "id">;

/** Plantillas en español de respaldo por clave de lang. */
const TEMPLATES: Readonly<Record<string, string>> = {
  LOST_LP: "%1 pierde %2 PV",
  WIN_LP: "%1 gana %2 PV",
  LOST_AP: "%1 pierde %2 PA",
  WIN_AP: "%1 gana %2 PA",
  LOST_MP: "%1 pierde %2 PM",
  WIN_MP: "%1 gana %2 PM",
  DIE: "%1 muere",
  HAS_LAUNCH_SPELL: "%1 lanza %2",
  CRITICAL_HIT: "¡Golpe crítico!",
  CRITICAL_MISS: "¡Fallo crítico!",
  CANT_MOVEOUT: "%1 no consigue escapar del placaje",
  ENTER_STATE: "%1 entra en el estado %2",
  EXIT_STATE: "%1 sale del estado %2",
  REDUCE_DAMAGES: "%1 reduce los daños en %2",
  RETURN_SPELL_OK: "%1 devuelve el hechizo",
  RETURN_SPELL_NO: "%1 no consigue devolver el hechizo",
  RETURN_DAMAGES: "%1 devuelve %2 puntos de daño",
  PLAYER_SET_FLAG: "%1 ha enseñado la celda %2.",
  INVISIBILITY: "%1 se vuelve invisible",
  VISIBILITY: "%1 se vuelve visible",
  HAS_START_TRAP: "%1 activa la trampa %2",
  HAS_START_GLIPH: "%1 activa el glifo %2",
  HAS_DODGE_AP: "%1 esquiva la pérdida de %2 PA",
  HAS_DODGE_MP: "%1 esquiva la pérdida de %2 PM",
  GAME_END: "Combate terminado",
};

function fill(template: string, params: readonly (string | number)[]): string {
  return template.replace(/%(\d+)/g, (whole, n: string) => {
    const p = params[Number(n) - 1];
    return p === undefined ? whole : String(p);
  });
}

/** Separador de miles con punto: `1250` pasa a `1.250`. */
function thousands(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function line(at: number, parts: ChatPart[]): FightLogLine {
  return { at, channel: "i", kind: "fight", parts };
}

/** Texto de una clave: el del lang si existe y no está vacío; si no, la plantilla de respaldo. */
function message(
  lang: LangData,
  key: string,
  params: readonly (string | number)[],
): string {
  const fromLang = actorLangOf(lang).text(key, params);
  // El lang del Flash marca con HTML (`<b>%1</b> pierde <b>%2</b> PDV.`); el chat pinta texto plano.
  if (fromLang !== null && fromLang !== "")
    return fromLang.replace(/<[^>]*>/g, "");
  return fill(TEMPLATES[key] ?? key, params);
}

/** Líneas de `printFightResultInfo` del propio: XP, kamas, XP de gremio y XP de montura. */
function resultLines(
  at: number,
  state: SessionState,
  lang: LangData,
): FightLogLine[] {
  const result = state.fight?.result ?? state.lastFightResult;
  const link = line(at, [
    { t: "fightResult", v: message(lang, "GAME_END", []) },
  ]);
  const ownId = state.character?.id;
  const own = result?.lines.find((l) => l.kind !== "chest" && l.id === ownId);
  if (own === undefined || own.kind === "chest") return [link];
  const rows: [string, number][] = [
    ["Experiencia ganada", own.xpWon],
    ["Kamas ganadas", own.kamas],
    ["Experiencia de gremio ganada", own.kind === "xp" ? own.xpGuild : 0],
    ["Experiencia de montura ganada", own.kind === "xp" ? own.xpMount : 0],
  ];
  return [
    link,
    ...rows
      .filter(([, n]) => n > 0)
      .map(([label, n]) =>
        line(at, [{ t: "text", v: `${label}: ${thousands(n)}` }]),
      ),
  ];
}

function textOf(
  event: FightEvent,
  action: FightAction | FightMarker,
  state: SessionState,
  lang: LangData,
): string | null {
  const name = (id: number | null): string =>
    id === null ? "" : fighterName(state, lang, id);
  switch (action.t) {
    case "lp":
      return action.delta === 0
        ? null
        : message(lang, action.delta < 0 ? "LOST_LP" : "WIN_LP", [
            name(action.targetId),
            Math.abs(action.delta),
          ]);
    case "ap":
    case "mp": {
      // 102 y 129 son PA y PM gastados al lanzar o moverse: el Flash no los comenta.
      const used =
        action.t === "ap" ? action.type === 102 : action.type === 129;
      if (used || action.delta === 0) return null;
      const unit = action.t === "ap" ? "AP" : "MP";
      return message(lang, `${action.delta < 0 ? "LOST" : "WIN"}_${unit}`, [
        name(action.targetId),
        Math.abs(action.delta),
      ]);
    }
    case "die":
      return message(lang, "DIE", [name(action.targetId)]);
    case "spell":
      return message(lang, "HAS_LAUNCH_SPELL", [
        name(event.actorId),
        spellName(lang, action.spellId),
      ]);
    case "critical":
      return message(lang, "CRITICAL_HIT", [name(event.actorId)]);
    case "criticalFail":
    case "weaponFail":
      return message(lang, "CRITICAL_MISS", [name(event.actorId)]);
    case "tackle":
      return message(lang, "CANT_MOVEOUT", [name(event.actorId)]);
    case "state":
      // Al entrar en la pelea el `GA;950` llega antes del `GM` de los luchadores: sin sprite el
      // Flash no escribe nada (`GameActionsEx.as:389-400`), y aquí saldría el id como nombre.
      if (!state.actors.has(action.targetId)) return null;
      // Un estado sin nombre en el lang (`ST[id].n`, `DofusTranslator.as:29937`) no tiene texto
      // que enseñar: se calla en vez de escribir «estado 3360».
      if (stateName(lang, action.stateId) === "") return null;
      return message(lang, action.on ? "ENTER_STATE" : "EXIT_STATE", [
        name(action.targetId),
        stateName(lang, action.stateId),
      ]);
    case "invisible":
      return message(lang, action.turns > 0 ? "INVISIBILITY" : "VISIBILITY", [
        name(action.targetId),
      ]);
    case "trap":
      return message(lang, "HAS_START_TRAP", [
        name(event.actorId),
        spellName(lang, action.spellId),
      ]);
    case "glyph":
      return message(lang, "HAS_START_GLIPH", [
        name(event.actorId),
        spellName(lang, action.spellId),
      ]);
    case "dodgeAp":
      return message(lang, "HAS_DODGE_AP", [
        name(action.targetId),
        action.value,
      ]);
    case "dodgeMp":
      return message(lang, "HAS_DODGE_MP", [
        name(action.targetId),
        action.value,
      ]);
    case "message": {
      // Solo los tres mensajes cuyo formato conocemos (105, 106, 107); el resto no da línea.
      const target = name(action.targetId);
      const first = action.values[0] ?? "";
      if (action.type === 105) {
        return message(lang, "REDUCE_DAMAGES", [target, first]);
      }
      if (action.type === 106) {
        return message(
          lang,
          first === "1" ? "RETURN_SPELL_OK" : "RETURN_SPELL_NO",
          [target],
        );
      }
      if (action.type === 107) {
        return message(lang, "RETURN_DAMAGES", [target, first]);
      }
      return null;
    }
    case "flag":
      // `Gf` (sprint 50, H43): `Game.as:onFlag` escribe `PLAYER_SET_FLAG` en `INFO_CHAT`.
      return message(lang, "PLAYER_SET_FLAG", [name(action.id), action.cell]);
    default:
      return null;
  }
}

/**
 * Líneas `kind: "fight"` (canal `"i"`, color `--c-chat-info`) de `events`, en orden, con las
 * claves de lang del sprint (`LOST_LP`, `WIN_LP`, `DIE`, `HAS_LAUNCH_SPELL`...) y los nombres
 * resueltos con `state` (actores) y `lang` (monstruos, hechizos, estados). `at` = `FightEvent.at`.
 * Los eventos sin mensaje no dan línea. El hito `end` da el enlace «Combate terminado» y las
 * líneas de XP, kamas, XP de gremio y XP de montura del propio.
 */
export function fightLogLines(
  events: readonly FightEvent[],
  state: SessionState,
  lang: LangData,
): FightLogLine[] {
  const out: FightLogLine[] = [];
  for (const event of events) {
    const action = event.action;
    if (action.t === "end") {
      out.push(...resultLines(event.at, state, lang));
      continue;
    }
    const text = textOf(event, action, state, lang);
    if (text !== null) out.push(line(event.at, [{ t: "text", v: text }]));
  }
  return out;
}
