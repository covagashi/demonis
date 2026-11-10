/**
 * Correspondencia de `FightEvent` a `FxCommand` (sprint 18, T2). Firma congelada por T1; tabla y
 * reglas en `docs/fight-ui.md` §10 (T2) y en la tarea T2 del sprint.
 *
 * `selectWorldModel` la llama con un solo evento cada vez (memoizada por identidad del evento),
 * así que el resultado de un evento no puede depender de los eventos vecinos: lo que haga falta
 * del contexto se lee de `state` (celda del lanzador, tipo del luchador del turno).
 */

import type { LangData } from "../lang/types";
import {
  FIGHT_DIE_ANIM_MS,
  type FightAction,
  type FightEvent,
  type FightMarker,
} from "../state/fight";
import type { SessionState } from "../state/types";
import type { FxCommand } from "../world/types";

/** Animación del lanzador al atacar con arma (el lang de clase no trae animaciones de arma). */
const WEAPON_ANIM = "anim1";
const WEAPON_BLOCK_MS = 600;
const CRITICAL_MS = 5000;
const CRITICAL_MISS_MS = 2000;
/** Provisional: duración de `highlight.swf` por confirmar con las capturas del Flash (T4). */
const TURN_CLIP_MS = 1000;
const CRITICAL_MISS_TEXT = "¡Fallo crítico!";
/** `clips/flag.swf`: 147 fotogramas a 40 fps (censo del pipeline). */
const FLAG_CLIP_MS = 3675;

/** `" -12"` si negativo, `"+8"` si positivo (`FightPointAnimManager.as`). */
function signed(delta: number): string {
  return delta < 0 ? ` -${-delta}` : `+${delta}`;
}

function casterCell(state: SessionState, id: number): number {
  return (
    state.fight?.fighters.get(id)?.cell ?? state.actors.get(id)?.cell ?? -1
  );
}

function spellAnim(
  anim: Extract<FightAction, { t: "spell" }>["anim"],
): string | readonly string[] | null {
  if (anim.kind !== "names" || anim.names.length === 0) return null;
  return anim.names.length === 1 ? (anim.names[0] ?? null) : anim.names;
}

function commandsOf(
  event: FightEvent,
  action: FightAction | FightMarker,
  state: SessionState,
): FxCommand[] {
  const actor = event.actorId;
  switch (action.t) {
    case "spell":
      if (actor === null) return [];
      return [
        {
          kind: "spell",
          casterId: actor,
          casterCell: casterCell(state, actor),
          cell: action.cell,
          gfx: String(action.gfx),
          level: action.level,
          displayType: action.visualType,
          casterAnim: spellAnim(action.anim),
          inFront: action.front,
        },
      ];
    case "visual":
      return [
        {
          kind: "visual",
          casterId: actor ?? 0,
          cell: action.cell,
          gfx: String(action.gfx),
          level: action.level,
          displayType: action.visualType,
        },
      ];
    case "weapon":
      return actor === null
        ? []
        : [
            {
              kind: "casterAnim",
              actorId: actor,
              anim: WEAPON_ANIM,
              blockMs: WEAPON_BLOCK_MS,
            },
          ];
    case "lp":
      return action.delta === 0
        ? []
        : [
            {
              kind: "points",
              actorId: action.targetId,
              text: signed(action.delta),
              style: action.delta < 0 ? "damage" : "heal",
            },
          ];
    case "ap":
    case "mp": {
      // 102 (PA gastados) y 129 (PM gastados) no enseñan número, igual que el Flash.
      const used =
        action.t === "ap" ? action.type === 102 : action.type === 129;
      return used || action.delta === 0
        ? []
        : [
            {
              kind: "points",
              actorId: action.targetId,
              text: signed(action.delta),
              style: action.t,
            },
          ];
    }
    case "die":
      return [
        {
          kind: "casterAnim",
          actorId: action.targetId,
          anim: "die",
          blockMs: FIGHT_DIE_ANIM_MS,
        },
        { kind: "remove", actorId: action.targetId },
      ];
    case "tackle":
      return actor === null
        ? []
        : [{ kind: "casterAnim", actorId: actor, anim: "hit", blockMs: 0 }];
    case "critical":
      return actor === null
        ? []
        : [
            {
              kind: "extraClip",
              actorId: actor,
              clip: "critical",
              durationMs: CRITICAL_MS,
            },
          ];
    case "criticalFail":
    case "weaponFail":
      return actor === null
        ? []
        : [
            {
              kind: "bubble",
              actorId: actor,
              text: CRITICAL_MISS_TEXT,
              durationMs: CRITICAL_MISS_MS,
            },
          ];
    case "slide":
      return [{ kind: "slide", actorId: action.targetId, cell: action.cell }];
    case "teleport":
      return [
        { kind: "teleport", actorId: action.targetId, cell: action.cell },
      ];
    case "turnStart":
      // Solo los personajes reciben `highlight.swf` (`onTurnStart` del Flash).
      return state.fight?.fighters.get(action.id)?.kind === "player"
        ? [
            {
              kind: "extraClip",
              actorId: action.id,
              clip: "turn",
              durationMs: TURN_CLIP_MS,
            },
          ]
        : [];
    case "flag":
      return [
        {
          kind: "cellMark",
          actorId: action.id,
          cell: action.cell,
          durationMs: FLAG_CLIP_MS,
        },
      ];
    default:
      // `state`, `buff`, mensajes, `trap`, `glyph`, `dodgeAp`, `dodgeMp` y el resto: solo log.
      return [];
  }
}

/**
 * Comandos de presentación de `events`, en orden. Puro: no envía nada ni toca el estado. El
 * `lang` no interviene hoy (los textos de los comandos son fijos); se conserva en la firma de T1.
 */
export function fightFxCommands(
  events: readonly FightEvent[],
  state: SessionState,
  _lang: LangData,
): FxCommand[] {
  return events.flatMap((event) => commandsOf(event, event.action, state));
}
