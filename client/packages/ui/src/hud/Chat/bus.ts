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
  return () => {
    set.delete(listener);
  };
}

function emit(sessionId: string, command: ChatInputCommand): void {
  for (const listener of listeners.get(sessionId) ?? []) listener(command);
}

/** Inserta `[Nombre]` en la entrada del chat de la sesión y registra la referencia. */
export function chatInsertItem(sessionId: string, item: ChatItemRef): void {
  emit(sessionId, { type: "item", item });
}

/** Pone un texto (por ejemplo `/w nombre `) en la entrada del chat de la sesión. */
export function chatPrefill(sessionId: string, text: string): void {
  emit(sessionId, { type: "text", text });
}
