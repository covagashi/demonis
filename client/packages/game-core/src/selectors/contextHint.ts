/**
 * Datos del aviso contextual del mundo (sprint 54, T5; `docs/hud-v16.md` §3): qué hay bajo el ratón
 * fuera de pelea. Puro y sin DOM. Conserva el contenido del nombre que el Flash pinta al pasar el
 * ratón por un actor (`actors/label.ts`): los grupos de monstruos traen su lista con niveles.
 */

import { selectActorLabel } from "../actors/label";
import type { ActorLang } from "../actors/types";
import { selectObjectMenu } from "../interactive/objectMenu";
import type { LangData } from "../lang/types";
import type { SessionState } from "../state/types";
import { className } from "./hud";

export interface ContextHintMember {
  name: string;
  level: number;
}

export type ContextHintData =
  | {
      kind: "player";
      name: string;
      /** Nombre de la clase; vacío si el lang no la conoce. */
      className: string;
      /** `null` si el paquete no trae el nivel. */
      level: number | null;
      guild: string | null;
    }
  | { kind: "npc"; name: string }
  | {
      kind: "monsterGroup";
      members: readonly ContextHintMember[];
      totalLevel: number;
      /** Bonus de estrellas en % (0 = sin él). */
      bonus: number;
    }
  | { kind: "object"; name: string }
  /** Lo demás con nombre (comerciantes, recaudadores, monturas de cercado): solo lectura. */
  | { kind: "other"; lines: readonly string[] };

/**
 * Aviso de un actor, o `null` en pelea, para el personaje propio (su menú sigue en el retrato) y
 * para los actores sin etiqueta.
 */
export function selectActorHint(
  state: SessionState,
  lang: LangData,
  actorLang: ActorLang,
  actorId: number,
): ContextHintData | null {
  if (state.fight !== null) return null;
  const actor = state.actors.get(actorId);
  if (actor === undefined || actor.id === state.character?.id) return null;
  const wire = actor.wire;
  switch (wire.type) {
    case "player": {
      const lp = wire.alignment.levelPlusId;
      return {
        kind: "player",
        name: wire.name,
        className: className(wire.classId, lang),
        level: lp === null ? null : lp - wire.id,
        guild: wire.guild?.name ?? null,
      };
    }
    case "npc":
      return {
        kind: "npc",
        name: actorLang.npcName(wire.templateId) ?? String(wire.templateId),
      };
    case "monsterGroup": {
      const members = wire.members
        .map((member, index) => ({
          index,
          name:
            actorLang.monster(member.templateId)?.name ??
            String(member.templateId),
          level: member.level,
        }))
        .sort((a, b) => b.level - a.level || a.index - b.index)
        .map(({ name, level }) => ({ name, level }));
      return {
        kind: "monsterGroup",
        members,
        totalLevel: wire.members.reduce((sum, m) => sum + m.level, 0),
        bonus: wire.bonus,
      };
    }
    default: {
      const label = selectActorLabel(actor, state, actorLang);
      return label === null ? null : { kind: "other", lines: label.lines };
    }
  }
}

/** Aviso de un objeto interactivo con menú (recursos, puertas, cofres...); `null` si no lo es. */
export function selectObjectHint(
  state: SessionState,
  lang: LangData,
  cell: number,
): ContextHintData | null {
  if (state.fight !== null) return null;
  const menu = selectObjectMenu(state, lang, cell, {
    shift: false,
    rightClick: false,
  });
  if (menu.kind !== "menu" || menu.title === "") return null;
  return { kind: "object", name: menu.title };
}
