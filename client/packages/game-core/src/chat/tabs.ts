/**
 * Pestañas del chat (sprint 23, T4). Una pestaña es una clave de texto: una de las públicas o
 * `private:<nombre>`. Puro; la UI (T10) la usa para pintar pestañas y contadores.
 */

import type { ChatState } from "../state/types";

export const PUBLIC_TABS = [
  "general",
  "party",
  "guild",
  "trade",
  "recruit",
] as const;
export type PublicChatTab = (typeof PUBLIC_TABS)[number];
export type ChatTab = PublicChatTab | `private:${string}`;

const PRIVATE_PREFIX = "private:";

/** Pestaña de una conversación privada con `name`. */
export function privateTab(name: string): ChatTab {
  return `${PRIVATE_PREFIX}${name}`;
}

/** Nombre del otro jugador si `tab` es privada; `null` si no. */
export function privateTabName(tab: string): string | null {
  return tab.startsWith(PRIVATE_PREFIX)
    ? tab.slice(PRIVATE_PREFIX.length)
    : null;
}

/**
 * Pestaña que recibe un canal de red: `$` grupo, `%` gremio, `:` comercio, `?` reclutamiento; el
 * resto (`*`, `#`, `!`, `^`, `@`, `e`, `i`, ...) va a general. Los privados (`F`/`T`) dependen del
 * nombre y se resuelven con `privateTab`.
 */
export function tabForChannel(channel: string): PublicChatTab {
  switch (channel) {
    case "$":
      return "party";
    case "%":
      return "guild";
    case ":":
      return "trade";
    case "?":
      return "recruit";
    default:
      return "general";
  }
}

/** Clave existente de `privates` que coincide con `name` sin distinguir mayúsculas. */
export function findPrivateKey(
  privates: ReadonlyMap<string, unknown>,
  name: string,
): string | undefined {
  if (privates.has(name)) return name;
  const lower = name.toLowerCase();
  for (const key of privates.keys()) {
    if (key.toLowerCase() === lower) return key;
  }
  return undefined;
}

/** Marca una pestaña como leída (contador a cero). Devuelve el mismo `chat` si ya lo estaba. */
export function markChatTabRead(chat: ChatState, tab: string): ChatState {
  if (!chat.unread.has(tab)) return chat;
  const unread = new Map(chat.unread);
  unread.delete(tab);
  return { ...chat, unread };
}
