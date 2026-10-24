/**
 * Intenciones de equipamientos rápidos (sprint 28 T3). Fuentes relativas a `02-game/src`:
 * `game/GameClient.java:1362-1394` y `:8512-8577` (`xE`, `xS`, `xL`, `xD`), `:8583-8646` (`OrA`).
 * Una regla local que falla devuelve `{ ok: false, reason }` y no envía nada; si pasa, el conjunto
 * queda pendiente (`inventory.quickSetPending`) hasta la respuesta del servidor.
 *
 * Rechazos: fase o personaje ausente `phase`; datos fuera de rango o nombre inválido `invalid`;
 * conjunto inexistente `notFound`; crear sobre uno existente `occupied`; equipar bloqueado:
 * `fight`, `busy` (intercambio), `dead` y `unavailable` (mapa 12277 y Gladiatrool; el motivo exacto
 * lo da `quickSetBlocked`).
 */

import { out } from "@dc/protocol";

import {
  type QuickSetBlock,
  quickSetBlocked,
  validateIcon,
  validateQuickSetIndex,
  validateQuickSetName,
} from "../rules/quickSets";
import type { QuickSetAction } from "../state/quickSets";
import type { SessionState } from "../state/types";
import { refuse } from "./login";
import type {
  IntentFailure,
  IntentOutcome,
  QuickSetCreateIntent,
  QuickSetDeleteIntent,
  QuickSetEquipIntent,
  QuickSetRenameIntent,
  QuickSetSaveIntent,
  SetQuickSetShortcutIntent,
} from "./types";

const SHORTCUT_MAX = 30;

const BLOCK_REASON: Readonly<Record<QuickSetBlock, IntentFailure>> = {
  fight: "fight",
  exchange: "busy",
  dead: "dead",
  gladiatrool: "unavailable",
  map12277: "unavailable",
};

const inWorld = (state: SessionState): boolean =>
  state.phase === "world" && state.character !== null;

function sendPending(
  state: SessionState,
  line: string,
  index: number,
  action: QuickSetAction,
  now: number,
): IntentOutcome {
  const quickSetPending = new Map(state.inventory.quickSetPending);
  quickSetPending.set(index, { action, at: now });
  return {
    result: { ok: true },
    state: {
      ...state,
      inventory: { ...state.inventory, quickSetPending, quickSetError: null },
    },
    effects: [{ type: "send", line }],
  };
}

function edit(
  state: SessionState,
  intent: QuickSetCreateIntent | QuickSetRenameIntent,
  now: number,
  action: "create" | "rename",
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  const name = validateQuickSetName(intent.name);
  if (
    !validateQuickSetIndex(intent.index) ||
    !validateIcon(intent.icon) ||
    name === null
  ) {
    return refuse(state, "invalid");
  }
  const exists = state.inventory.quickSets.has(intent.index);
  if (action === "create" && exists) return refuse(state, "occupied");
  if (action === "rename" && !exists) return refuse(state, "notFound");
  return sendPending(
    state,
    out.item.quickSetEdit(intent.index, intent.icon, name),
    intent.index,
    action,
    now,
  );
}

/** `xE<n>|<icono>|<nombre>` para un hueco libre; el servidor guarda lo equipado. */
export function quickSetCreateIntent(
  state: SessionState,
  intent: QuickSetCreateIntent,
  now: number,
): IntentOutcome {
  return edit(state, intent, now, "create");
}

/** `xE<n>|<icono>|<nombre>` sobre un conjunto existente: solo renombra, conserva los objetos. */
export function quickSetRenameIntent(
  state: SessionState,
  intent: QuickSetRenameIntent,
  now: number,
): IntentOutcome {
  return edit(state, intent, now, "rename");
}

/** `xS<n>`: guarda el equipo actual en un conjunto existente. */
export function quickSetSaveIntent(
  state: SessionState,
  intent: QuickSetSaveIntent,
  now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validateQuickSetIndex(intent.index)) return refuse(state, "invalid");
  if (!state.inventory.quickSets.has(intent.index)) {
    return refuse(state, "notFound");
  }
  return sendPending(
    state,
    out.item.quickSetSave(intent.index),
    intent.index,
    "save",
    now,
  );
}

/** `xL<n>`: equipa el conjunto (existente y sin bloqueo local). */
export function quickSetEquipIntent(
  state: SessionState,
  intent: QuickSetEquipIntent,
  now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validateQuickSetIndex(intent.index)) return refuse(state, "invalid");
  if (!state.inventory.quickSets.has(intent.index)) {
    return refuse(state, "notFound");
  }
  const blocked = quickSetBlocked(state);
  if (blocked !== null) return refuse(state, BLOCK_REASON[blocked]);
  return sendPending(
    state,
    out.item.quickSetLoad(intent.index),
    intent.index,
    "equip",
    now,
  );
}

/** `xD<n>`: borra el conjunto; el servidor quita antes los accesos que apuntaban a él. */
export function quickSetDeleteIntent(
  state: SessionState,
  intent: QuickSetDeleteIntent,
  now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (!validateQuickSetIndex(intent.index)) return refuse(state, "invalid");
  if (!state.inventory.quickSets.has(intent.index)) {
    return refuse(state, "notFound");
  }
  return sendPending(
    state,
    out.item.quickSetDelete(intent.index),
    intent.index,
    "delete",
    now,
  );
}

/** `OrA<pos>;-<index+1>`: acceso rápido a un conjunto existente (sin él el servidor calla). */
export function setQuickSetShortcutIntent(
  state: SessionState,
  intent: SetQuickSetShortcutIntent,
  _now: number,
): IntentOutcome {
  if (!inWorld(state)) return refuse(state, "phase");
  if (
    !Number.isSafeInteger(intent.position) ||
    intent.position < 1 ||
    intent.position > SHORTCUT_MAX ||
    !validateQuickSetIndex(intent.index)
  ) {
    return refuse(state, "invalid");
  }
  if (!state.inventory.quickSets.has(intent.index)) {
    return refuse(state, "notFound");
  }
  return {
    result: { ok: true },
    state,
    effects: [
      {
        type: "send",
        line: out.hud.setItemShortcut(intent.position, -(intent.index + 1)),
      },
    ],
  };
}
