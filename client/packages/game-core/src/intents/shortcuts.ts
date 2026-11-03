/**
 * Intenciones de las barras de accesos rápidos (sprint 16 T3). Fuentes: hechizos
 * `game/GameClient.java:10082-10120` (`SM`, `SR`), objetos `game/GameClient.java:8603-8666`
 * (`OrA`, `OrM`, `OrR`), todas en `02-game/src`.
 */

import { out } from "@dc/protocol";

import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentOutcome,
  MoveItemShortcutIntent,
  MoveSpellShortcutIntent,
  RemoveItemShortcutIntent,
  RemoveSpellShortcutIntent,
  SetItemShortcutIntent,
} from "./types";

const SPELL_MAX = 31;
const ITEM_MAX = 30;

const inRange = (n: unknown, max: number): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 1 && n <= max;

const inWorld = (state: SessionState): boolean =>
  state.phase === "world" && state.character !== null;

function send(state: SessionState, line: string): IntentOutcome {
  return {
    result: { ok: true },
    state,
    effects: [{ type: "send", line }],
  };
}

export function moveSpellShortcutIntent(
  state: SessionState,
  intent: MoveSpellShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!inRange(intent.position, SPELL_MAX)) return refuse(state, "invalid");
  if (!Number.isSafeInteger(intent.spellId) || intent.spellId < 0) {
    return refuse(state, "invalid");
  }
  // El servidor contesta `BN` a un hechizo que el personaje no tiene.
  if (!state.spells.byId.has(intent.spellId)) return refuse(state, "notFound");
  return send(state, out.hud.moveSpell(intent.spellId, intent.position));
}

export function removeSpellShortcutIntent(
  state: SessionState,
  intent: RemoveSpellShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!inRange(intent.position, SPELL_MAX)) return refuse(state, "invalid");
  return send(state, out.hud.removeSpell(intent.position));
}

export function setItemShortcutIntent(
  state: SessionState,
  intent: SetItemShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!inRange(intent.position, ITEM_MAX)) return refuse(state, "invalid");
  const { guid } = intent;
  const quickSet = Number.isSafeInteger(guid) && guid >= -10 && guid <= -1;
  if (!quickSet && !(Number.isSafeInteger(guid) && guid > 0)) {
    return refuse(state, "invalid");
  }
  // `guid` ya es un número (el protocolo convirtió el hex de `ASK`/`OAKO`): `OrA` lo quiere en
  // decimal, que es lo que escribe `wireInt`.
  return send(state, out.hud.setItemShortcut(intent.position, guid));
}

export function moveItemShortcutIntent(
  state: SessionState,
  intent: MoveItemShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (
    !inRange(intent.from, ITEM_MAX) ||
    !inRange(intent.to, ITEM_MAX) ||
    intent.from === intent.to
  ) {
    return refuse(state, "invalid");
  }
  // Sin acceso en el origen el servidor no contesta nada.
  if (!state.inventory.shortcuts.has(intent.from)) {
    return refuse(state, "notFound");
  }
  return send(state, out.hud.moveItemShortcut(intent.from, intent.to));
}

export function removeItemShortcutIntent(
  state: SessionState,
  intent: RemoveItemShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!inRange(intent.position, ITEM_MAX)) return refuse(state, "invalid");
  return send(state, out.hud.removeItemShortcut(intent.position));
}
