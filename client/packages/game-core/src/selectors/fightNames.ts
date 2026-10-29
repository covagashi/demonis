/**
 * Nombres y datos de retrato de los luchadores para los selectores de presentación de la pelea
 * (sprint 18, T2). Puro: lee `actors`, `fight` y `character` del estado y el lang `monsters`,
 * `names` y `states`; nunca lanza.
 */

import { createActorLang } from "../actors/lang";
import type { ActorLang } from "../actors/types";
import type { LangData } from "../lang/types";
import { modernCatalogOf, spellInfo } from "../spells/spellInfo";
import type { SessionState } from "../state/types";

type Rec = Readonly<Record<string, unknown>>;

function rec(value: unknown): Rec | null {
  return typeof value === "object" && value !== null ? (value as Rec) : null;
}

/** Lang de actores (`createActorLang`) memoizado por identidad del lang. */
const actorLangs = new WeakMap<LangData, ActorLang>();

export function actorLangOf(lang: LangData): ActorLang {
  let al = actorLangs.get(lang);
  if (al === undefined) {
    al = createActorLang(lang);
    actorLangs.set(lang, al);
  }
  return al;
}

/**
 * Nombre de un luchador: personaje del `ActorWire`, monstruo del lang `monsters`, recaudador del
 * lang `names`; si no hay actor, la entidad controlada (`AB`), el propio personaje o el id.
 */
export function fighterName(
  state: SessionState,
  lang: LangData,
  id: number,
): string {
  const wire = state.actors.get(id)?.wire;
  if (wire !== undefined) {
    switch (wire.type) {
      case "fighterPlayer":
      case "player":
      case "merchant":
        return wire.name;
      case "fighterMonster":
      case "monster":
      case "creature":
        return (
          actorLangOf(lang).monster(wire.templateId)?.name ??
          String(wire.templateId)
        );
      case "fighterCollector":
      case "collector":
        return (
          actorLangOf(lang).collectorName(wire.nameIds[0], wire.nameIds[1]) ??
          `${wire.nameIds[0]},${wire.nameIds[1]}`
        );
      default:
        break;
    }
  }
  const info = state.fight?.controlledInfo;
  if (info != null && info.id === id) return info.name;
  if (state.character?.id === id) return state.character.name;
  return String(id);
}

/** Nivel de un luchador (0 si no se conoce): el del `ActorWire` o el de su grado de monstruo. */
export function fighterLevel(
  state: SessionState,
  lang: LangData,
  id: number,
): number {
  const wire = state.actors.get(id)?.wire;
  if (wire !== undefined) {
    switch (wire.type) {
      case "fighterPlayer":
      case "fighterCollector":
        return wire.level;
      case "fighterMonster":
        return (
          actorLangOf(lang).monster(wire.templateId)?.levels[wire.grade - 1] ??
          0
        );
      default:
        break;
    }
  }
  const info = state.fight?.controlledInfo;
  if (info != null && info.id === id) return info.level;
  return state.character?.id === id ? state.character.level : 0;
}

/** Gfx principal del actor del luchador; `null` si no hay actor o no es de pelea. */
export function fighterGfx(state: SessionState, id: number): number | null {
  const wire = state.actors.get(id)?.wire;
  if (
    wire !== undefined &&
    (wire.type === "fighterPlayer" ||
      wire.type === "fighterMonster" ||
      wire.type === "fighterCollector")
  ) {
    return wire.gfx.main.gfxId;
  }
  return null;
}

/**
 * Nombre de un estado de pelea: lang `states` (`ST[id]`, texto o `{ n }`); `""` si no lo tiene
 * (los estados modernos de `ModernStateProtocol.java:29` no están en `states.json`).
 */
export function stateName(lang: LangData, stateId: number): string {
  const entry = rec(rec(lang.states)?.ST)?.[String(stateId)];
  if (typeof entry === "string" && entry !== "") return entry;
  const n = rec(entry)?.n;
  return typeof n === "string" && n !== "" ? n : "";
}

/**
 * Nombre de un hechizo: `spellInfo` (`spells.S[id].n` o el catálogo moderno del sprint 28); si no
 * está en ninguno, «hechizo <id>».
 */
export function spellName(lang: LangData, spellId: number): string {
  const info = spellInfo(spellId, lang, modernCatalogOf(lang));
  return info.source !== "unknown" && info.name !== ""
    ? info.name
    : `hechizo ${spellId}`;
}

/** Nombre de un objeto: `items.I.u[id].n`; si falta, «objeto <id>». */
export function itemName(lang: LangData, templateId: number): string {
  const n = rec(rec(rec(rec(lang.items)?.I)?.u)?.[String(templateId)])?.n;
  return typeof n === "string" && n.trim() !== ""
    ? n.trim()
    : `objeto ${templateId}`;
}
