/**
 * Texto al pasar el ratón (sprint 13, T3): reglas en `sprints/sprint-13-actores.md`, «Nombre al
 * pasar el ratón», y `ActorLabel` en `types.ts`.
 */

import type { ActorWire } from "@dc/protocol";

import type { SessionState } from "../state/types";
import {
  type Actor,
  type ActorLabel,
  type ActorLang,
  LABEL_COLOR_CHARACTER,
  LABEL_COLOR_OTHER,
  NPC_ALIGNMENT_COLORS,
} from "./types";

/** `NPC_ALIGNMENT_COLORS[a]` si `a` está en 0..2; si no, el color por defecto. */
function alignmentColor(alignment: number): number {
  return NPC_ALIGNMENT_COLORS[alignment] ?? LABEL_COLOR_OTHER;
}

function withLevel(name: string, level: number | null | undefined): string {
  return level === null || level === undefined ? name : `${name} (${level})`;
}

function collectorName(
  lang: ActorLang,
  nameIds: readonly [number, number],
): string {
  return (
    lang.collectorName(nameIds[0], nameIds[1]) ?? `${nameIds[0]},${nameIds[1]}`
  );
}

function monsterName(lang: ActorLang, templateId: number): string {
  return lang.monster(templateId)?.name ?? String(templateId);
}

function build(
  wire: ActorWire,
  fighting: boolean,
  lang: ActorLang,
): ActorLabel | null {
  switch (wire.type) {
    case "player": {
      if (fighting) {
        const lp = wire.alignment.levelPlusId;
        return {
          lines: [withLevel(wire.name, lp === null ? null : lp - wire.id)],
          color: LABEL_COLOR_CHARACTER,
        };
      }
      return {
        lines: wire.guild === null ? [wire.name] : [wire.name, wire.guild.name],
        color: LABEL_COLOR_CHARACTER,
      };
    }
    case "fighterPlayer":
      return {
        lines: [withLevel(wire.name, wire.level)],
        color: LABEL_COLOR_CHARACTER,
      };
    case "npc":
      return {
        lines: [lang.npcName(wire.templateId) ?? String(wire.templateId)],
        color: LABEL_COLOR_OTHER,
      };
    case "monster":
    case "creature":
    case "fighterMonster": {
      const m = lang.monster(wire.templateId);
      return {
        lines: [
          withLevel(
            m?.name ?? String(wire.templateId),
            m?.levels[wire.grade - 1],
          ),
        ],
        color: m === null ? LABEL_COLOR_OTHER : alignmentColor(m.alignment),
      };
    }
    case "monsterGroup": {
      // Orden estable: a igual nivel, el del paquete.
      const members = wire.members
        .map((member, index) => ({ member, index }))
        .sort((a, b) => b.member.level - a.member.level || a.index - b.index);
      const total = wire.members.reduce((sum, m) => sum + m.level, 0);
      let alignment = -1;
      for (const member of wire.members) {
        const a = lang.monster(member.templateId)?.alignment ?? -1;
        if (a !== -1) alignment = a;
      }
      const label: ActorLabel = {
        lines: members.map(({ member }) =>
          withLevel(monsterName(lang, member.templateId), member.level),
        ),
        title: `${lang.text("LEVEL") ?? "Nivel"} ${total}`,
        color: alignmentColor(alignment),
      };
      if (wire.bonus > 0) label.stars = wire.bonus;
      return label;
    }
    case "merchant":
      return { lines: [wire.name], color: LABEL_COLOR_CHARACTER };
    case "collector":
      return {
        lines: [collectorName(lang, wire.nameIds), wire.guild.name],
        color: LABEL_COLOR_OTHER,
      };
    case "fighterCollector":
      return {
        lines: [withLevel(collectorName(lang, wire.nameIds), wire.level)],
        color: LABEL_COLOR_OTHER,
      };
    case "parkMount": {
      const modelName = lang.mountModel(wire.modelId)?.name ?? wire.name;
      const text = lang.text("MOUNT_PARK_OVERHEAD", [
        modelName,
        wire.level,
        wire.ownerName,
      ]);
      return {
        lines: text === null ? [modelName] : text.split("\n"),
        color: LABEL_COLOR_CHARACTER,
      };
    }
    case "prism":
      return { lines: [wire.name], color: alignmentColor(wire.alignment) };
    case "mutant":
      return null;
  }
}

interface Cached {
  fighting: boolean;
  label: ActorLabel | null;
}

const cache = new WeakMap<Actor, WeakMap<ActorLang, Cached>>();

/**
 * Etiqueta del actor, o `null` si no tiene (mutantes). `state` solo aporta si hay pelea
 * (`state.fight !== null`: jugadores y monstruos añaden ` (<nivel>)`). Memoizada por identidad de
 * `actor`, `lang` y del booleano de pelea.
 */
export function selectActorLabel(
  actor: Actor,
  state: SessionState,
  lang: ActorLang,
): ActorLabel | null {
  const fighting = state.fight !== null;
  let inner = cache.get(actor);
  if (inner === undefined) {
    inner = new WeakMap();
    cache.set(actor, inner);
  }
  const hit = inner.get(lang);
  if (hit !== undefined && hit.fighting === fighting) return hit.label;
  const label = build(actor.wire, fighting, lang);
  inner.set(lang, { fighting, label });
  return label;
}
