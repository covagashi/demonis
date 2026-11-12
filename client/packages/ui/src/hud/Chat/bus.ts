/**
 * Canal de eventos por sesión entre cualquier panel y la entrada del chat (sprint 16, T5):
 * `chatInsertItem` es lo que llama un `Mayús+clic` sobre un objeto en cualquier panel.
 */

import type { ChatItemRef } from "@dc/game-core";

export type ChatInputCommand =
  | { type: "item"; item: ChatItemRef }
  | { type: "text"; text: string };

type Listener = (command: ChatInputCommand) => void;

const listeners = new Map<string, Set<Listener>>();
/**
 * Órdenes que llegaron con el chat plegado (sin entrada montada): se entregan en cuanto la entrada se
 * monta (sprint 54, T5). Pocas y recientes: es el texto de un susurro o un objeto, no un historial.
 */
const pending = new Map<string, ChatInputCommand[]>();
const PENDING_MAX = 8;
const demand = new Set<() => void>();

export function subscribeChatInput(
  sessionId: string,
  listener: Listener,
): () => void {
  let set = listeners.get(sessionId);
  if (set === undefined) {
    set = new Set();
    listeners.set(sessionId, set);
  }
  set.add(listener);
  const queued = pending.get(sessionId);
  if (queued !== undefined) {
    pending.delete(sessionId);
    for (const command of queued) listener(command);
  }
  return () => {
    set.delete(listener);
  };
}

/**
 * Avisa de que alguien quiere escribir en el chat y no hay entrada montada (chat plegado, sprint 54,
 * T5): el HUD lo despliega, y la entrada recibe entonces la orden pendiente.
 */
export function subscribeChatDemand(listener: () => void): () => void {
  demand.add(listener);
  return () => {
    demand.delete(listener);
  };
}

function emit(sessionId: string, command: ChatInputCommand): void {
  const set = listeners.get(sessionId);
  if (set === undefined || set.size === 0) {
    pending.set(
      sessionId,
      [...(pending.get(sessionId) ?? []), command].slice(-PENDING_MAX),
    );
    for (const listener of [...demand]) listener();
    return;
  }
  for (const listener of set) listener(command);
}

/** Inserta `[Nombre]` en la entrada del chat de la sesión y registra la referencia. */
export function chatInsertItem(sessionId: string, item: ChatItemRef): void {
  emit(sessionId, { type: "item", item });
}

/** Pone un texto (por ejemplo `/w nombre `) en la entrada del chat de la sesión. */
export function chatPrefill(sessionId: string, text: string): void {
  emit(sessionId, { type: "text", text });
}
